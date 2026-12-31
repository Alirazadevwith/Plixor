from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import func, select

from graph import nodes
from models.enums import SubmissionStatus, UserRole
from models.models import AssignmentSubmission, Student, User
from services.ai_service import ai_service
from tests.conftest import auth_headers
from tests.test_grading_graph import _StubLLM


@pytest.fixture(autouse=True)
def stub_llm(monkeypatch):
    monkeypatch.setattr(nodes, "get_chat_model", lambda *a, **k: _StubLLM())


async def _graded_assignment(client, db, make_assignment, make_student):
    assignment = await make_assignment()
    student = await make_student(section=assignment.section)
    headers = auth_headers(student.user)
    await client.post(
        f"/api/assignments/{assignment.id}/document",
        files={"file": ("essay.txt", ("photosynthesis " + "word " * 40).encode())},
        headers=headers,
    )
    await client.post(f"/api/assignments/{assignment.id}/turn-in", headers=headers)
    submission = await db.scalar(select(AssignmentSubmission))
    await ai_service._do_evaluate_assignment(submission.id, db)
    await db.commit()
    teacher = await db.get(User, assignment.teacher_id)
    return assignment, submission, headers, auth_headers(teacher)


async def test_marks_are_provisional_until_the_teacher_approves(
    client, db, make_assignment, make_student
):
    _, submission, student, teacher = await _graded_assignment(
        client, db, make_assignment, make_student
    )
    base = f"/api/assignments/submissions/{submission.id}"

    early = await client.get(f"{base}/evaluation", headers=student)
    assert early.status_code == 200
    assert early.json()["review_reason"] is None
    row = (await client.get("/api/assignments/student/results", headers=student)).json()[0]
    assert row["status"] == "submitted"
    assert row["total_score"] is not None
    listed = (await client.get("/api/assignments/student/available", headers=student)).json()
    assert listed[0]["total_score"] is not None
    assert (await client.get(f"{base}/evaluation", headers=teacher)).status_code == 200

    assert (await client.post(f"{base}/approve", headers=teacher)).status_code == 200

    assert (await client.get(f"{base}/evaluation", headers=student)).status_code == 200
    row = (await client.get("/api/assignments/student/results", headers=student)).json()[0]
    assert row["status"] == "evaluated"
    assert row["total_score"] is not None


async def test_exam_score_is_provisional_until_the_teacher_approves(
    client, db, make_exam, make_student, make_submission
):
    submission = await make_submission(status=SubmissionStatus.submitted)
    submission.total_score = 7.0
    await db.commit()
    student = await db.get(Student, submission.student_id)
    user = await db.get(User, student.user_id)
    headers = auth_headers(user)

    for path in (
        f"/api/submissions/{submission.id}",
        "/api/submissions/my",
        f"/api/submissions/student/exam/{submission.exam_id}",
    ):
        body = (await client.get(path, headers=headers)).json()
        row = body[0] if isinstance(body, list) else body
        assert (row["total_score"], row["awaiting_review"]) == (7.0, True), path

    hidden = await client.get(f"/api/submissions/{submission.id}/evaluation", headers=headers)
    assert hidden.status_code == 404


async def test_moving_the_deadline_keeps_submitted_work(
    client, db, make_assignment, make_student
):
    assignment, _, _, teacher = await _graded_assignment(
        client, db, make_assignment, make_student
    )

    response = await client.put(
        f"/api/assignments/{assignment.id}",
        headers=teacher,
        json={
            "title": assignment.title,
            "instructions": assignment.instructions,
            "total_marks": assignment.total_marks,
            "section_id": str(assignment.section_id),
            "due_at": (datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
        },
    )

    assert response.status_code == 200
    assert await db.scalar(select(func.count(AssignmentSubmission.id))) == 1


async def test_teacher_edits_to_criteria_are_saved_on_approval(
    client, db, make_assignment, make_student
):
    _, submission, _, teacher = await _graded_assignment(
        client, db, make_assignment, make_student
    )
    base = f"/api/assignments/submissions/{submission.id}"
    scores = (await client.get(f"{base}/evaluation", headers=teacher)).json()["criterion_scores"]
    edited = [{"criterion_id": s["criterion_id"], "score": 1.0} for s in scores]

    response = await client.post(
        f"{base}/override",
        headers=teacher,
        json={"total_score": 2.0, "override_reason": "reviewed", "criterion_scores": edited},
    )

    assert response.status_code == 200
    assert response.json()["raw_score"] == len(scores)
    assert response.json()["total_score"] == 2.0


async def test_rubric_is_locked_while_a_result_awaits_approval(
    client, db, make_assignment, make_student
):
    assignment, _, _, teacher = await _graded_assignment(
        client, db, make_assignment, make_student
    )

    response = await client.put(
        f"/api/assignments/{assignment.id}/criteria", headers=teacher, json={"criteria": []}
    )

    assert response.status_code == 400


async def test_second_teacher_cannot_take_over_an_enrolled_account(
    client, db, make_section, make_student
):
    existing = await make_student(password="oldpass123")
    section = await make_section()
    headers = auth_headers(await db.get(User, section.teacher_id))
    base = f"/api/sections/{section.id}/students"

    added = await client.post(
        base,
        headers=headers,
        json={
            "email": existing.user.email,
            "password": "attacker-pass",
            "full_name": "Other Name",
            "roll_number": "X1",
            "department": "CS",
            "semester": "5",
        },
    )

    assert added.json()["linked_account"] is True
    assert added.json()["temporary_password"] is None
    reset = await client.post(f"{base}/{added.json()['id']}/reset-password", headers=headers)
    assert reset.status_code == 403
    login = await client.post(
        "/api/auth/login", json={"email": existing.user.email, "password": "oldpass123"}
    )
    assert login.status_code == 200


async def test_new_account_needs_a_password(client, db, make_section):
    section = await make_section()
    headers = auth_headers(await db.get(User, section.teacher_id))

    response = await client.post(
        f"/api/sections/{section.id}/students",
        headers=headers,
        json={
            "email": "nobody@example.com",
            "full_name": "No Password",
            "roll_number": "X2",
            "department": "CS",
            "semester": "5",
        },
    )

    assert response.status_code == 400
