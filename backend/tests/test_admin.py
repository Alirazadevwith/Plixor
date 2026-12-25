import uuid

from core.messages import Messages
from models.enums import ExamStatus, SubmissionStatus, UserRole
from models.models import CheatingLog, Evaluation, Submission
from services.ai_service import ai_service
from tests.conftest import auth_headers


async def test_non_admin_cannot_access_admin_routes(client, make_teacher, make_student):
    teacher = await make_teacher()
    student = await make_student()

    for user in (teacher, student.user):
        for path in (
            "/api/admin/overview",
            "/api/admin/users",
            "/api/admin/grading-issues",
            "/api/admin/activity",
            "/api/admin/proctoring-logs",
            "/api/admin/analytics",
            "/api/admin/analytics/export",
        ):
            res = await client.get(path, headers=auth_headers(user))
            assert res.status_code == 403


async def test_admin_overview_counts_platform_entities(
    client, make_user, make_teacher, make_student, make_exam
):
    admin = await make_user(role=UserRole.admin)
    teacher = await make_teacher()
    student = await make_student()
    await make_exam(teacher=teacher, section=student.section)

    res = await client.get("/api/admin/overview", headers=auth_headers(admin))
    assert res.status_code == 200
    body = res.json()
    assert body["users"]["admins"] >= 1
    assert body["users"]["teachers"] >= 1
    assert body["users"]["students"] >= 1
    assert body["academic"]["exams"] >= 1
    assert "ai_provider" in body
    assert body["system_health"]["database"] == "connected"
    assert "proctoring_violations" in body


async def test_admin_user_lifecycle_password_reset_and_self_protection(client, make_user):
    admin = await make_user(role=UserRole.admin)
    email = f"newteacher_{uuid.uuid4().hex[:6]}@example.com"

    # Create a teacher user
    create_res = await client.post(
        "/api/admin/users",
        json={
            "email": email,
            "password": "password123",
            "full_name": "New Teacher",
            "role": "teacher",
        },
        headers=auth_headers(admin),
    )
    assert create_res.status_code == 201
    created = create_res.json()
    assert created["role"] == "teacher"
    assert created["is_active"] is True

    # Reset user password and verify login works with new password
    reset_res = await client.post(
        f"/api/admin/users/{created['id']}/reset-password",
        json={"new_password": "newpassword456"},
        headers=auth_headers(admin),
    )
    assert reset_res.status_code == 204
    login_res = await client.post(
        "/api/auth/login",
        json={"email": email, "password": "newpassword456"},
    )
    assert login_res.status_code == 200

    # Filter users by search
    list_res = await client.get(
        "/api/admin/users?role=teacher&search=New Teacher",
        headers=auth_headers(admin),
    )
    assert list_res.status_code == 200
    assert any(u["id"] == created["id"] for u in list_res.json())

    # Update user role & active state
    patch_res = await client.patch(
        f"/api/admin/users/{created['id']}",
        json={"role": "admin", "is_active": False},
        headers=auth_headers(admin),
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["role"] == "admin"
    assert patch_res.json()["is_active"] is False

    # Self-demote / self-deactivate is refused
    self_patch = await client.patch(
        f"/api/admin/users/{admin.id}",
        json={"is_active": False},
        headers=auth_headers(admin),
    )
    assert self_patch.status_code == 400
    assert self_patch.json()["detail"] == Messages.CANNOT_MODIFY_SELF

    # Self-delete is refused
    self_del = await client.delete(
        f"/api/admin/users/{admin.id}",
        headers=auth_headers(admin),
    )
    assert self_del.status_code == 400
    assert self_del.json()["detail"] == Messages.CANNOT_DELETE_SELF

    # Deleting other user succeeds
    del_res = await client.delete(
        f"/api/admin/users/{created['id']}",
        headers=auth_headers(admin),
    )
    assert del_res.status_code == 204


async def test_admin_grading_issues_retry_and_bulk_regrade(
    db, client, make_user, make_submission, monkeypatch
):
    scheduled = []

    async def fake_eval(sid, db=None):
        scheduled.append(sid)

    monkeypatch.setattr(ai_service, "evaluate_submission", fake_eval)

    admin = await make_user(role=UserRole.admin)
    sub = await make_submission(status=SubmissionStatus.grading_failed)
    db.add(
        Evaluation(
            submission_id=sub.id,
            total_score=0.0,
            needs_review=True,
            review_reason="Provider timeout",
        )
    )
    await db.flush()

    issues_res = await client.get("/api/admin/grading-issues", headers=auth_headers(admin))
    assert issues_res.status_code == 200
    assert any(i["id"] == str(sub.id) and i["kind"] == "exam" for i in issues_res.json())

    # Retry single
    retry_res = await client.post(
        f"/api/admin/grading-issues/exam/{sub.id}/retry",
        headers=auth_headers(admin),
    )
    assert retry_res.status_code == 200
    assert retry_res.json()["scheduled"] == 1
    assert sub.id in scheduled

    # Reset back to grading_failed and test bulk regrade
    sub.status = SubmissionStatus.grading_failed
    db.add(sub)
    await db.flush()

    bulk_res = await client.post("/api/admin/regrade-failed", headers=auth_headers(admin))
    assert bulk_res.status_code == 200
    assert bulk_res.json()["scheduled_exams"] >= 1


async def test_admin_proctoring_analytics_export_and_exam_close(
    db, client, make_user, make_exam, make_submission
):
    admin = await make_user(role=UserRole.admin)
    exam = await make_exam(status=ExamStatus.active, total_marks=20.0)
    sub = await make_submission(exam=exam, status=SubmissionStatus.evaluated)
    sub.total_score = 16.0
    db.add(sub)
    db.add(
        CheatingLog(
            submission_id=sub.id,
            event_type="tab_switch",
            event_data="Switched tab",
            warning_count=1,
        )
    )
    await db.flush()

    # Proctoring logs
    proc_res = await client.get("/api/admin/proctoring-logs", headers=auth_headers(admin))
    assert proc_res.status_code == 200
    assert any(l["submission_id"] == str(sub.id) for l in proc_res.json())

    # Analytics
    ana_res = await client.get("/api/admin/analytics", headers=auth_headers(admin))
    assert ana_res.status_code == 200
    row = next(r for r in ana_res.json() if r["id"] == str(exam.id))
    assert row["avg_score"] == 16.0
    assert row["pass_rate_percent"] == 100.0

    # Export CSV
    exp_res = await client.get("/api/admin/analytics/export", headers=auth_headers(admin))
    assert exp_res.status_code == 200
    assert "text/csv" in exp_res.headers["content-type"]
    assert exam.title in exp_res.text

    # Force close exam
    close_res = await client.post(
        f"/api/admin/exams/{exam.id}/close", headers=auth_headers(admin)
    )
    assert close_res.status_code == 200
    assert close_res.json()["status"] == "completed"
