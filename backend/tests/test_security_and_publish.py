import pytest
from sqlalchemy import text

from models.enums import ExamStatus, QuestionType, SubmissionStatus, UserRole
from tests.conftest import auth_headers


async def test_public_registration_cannot_create_an_admin(client):
    res = await client.post(
        "/api/auth/register",
        json={
            "email": "intruder@example.com",
            "password": "password123",
            "role": "admin",
            "full_name": "Intruder",
        },
    )
    assert res.status_code == 422


@pytest.mark.parametrize("role", [UserRole.student, UserRole.teacher])
async def test_ai_health_is_closed_to_non_admins(client, make_user, role):
    user = await make_user(role=role)
    assert (await client.get("/health/ai", headers=auth_headers(user))).status_code == 403


async def test_ai_health_is_closed_without_sign_in(client):
    assert (await client.get("/health/ai")).status_code in (401, 403)


async def test_evaluation_queue_is_reachable(client, make_teacher):
    teacher = await make_teacher()
    res = await client.get("/api/submissions/queue", headers=auth_headers(teacher))
    assert res.status_code == 200
    assert res.json() == []


async def test_exam_queue_excludes_auto_zero_for_non_submitters(
    client, make_exam, make_student, make_submission
):
    exam = await make_exam(status=ExamStatus.completed)
    absent = await make_submission(
        exam=exam,
        student=await make_student(section=exam.section),
        status=SubmissionStatus.evaluated,
    )
    submitted = await make_submission(
        exam=exam,
        student=await make_student(section=exam.section),
        status=SubmissionStatus.submitted,
    )

    res = await client.get(
        "/api/submissions/queue",
        headers=auth_headers(exam.teacher),
    )

    assert res.status_code == 200
    assert [row["id"] for row in res.json()] == [str(submitted.id)]
    assert str(absent.id) not in {row["id"] for row in res.json()}


async def test_publish_is_refused_when_marks_do_not_add_up(
    db, client, make_exam, make_question
):
    exam = await make_exam(status=ExamStatus.draft, total_marks=5.0)
    await make_question(exam=exam, question_type=QuestionType.mcq, marks=10.0)

    res = await client.post(
        f"/api/exams/{exam.id}/publish", headers=auth_headers(exam.teacher)
    )

    assert res.status_code == 400
    assert "add up to 10" in res.json()["detail"]


async def test_temporary_password_is_encrypted_at_rest(db, make_student):
    student = await make_student()
    student.temporary_password = "Temp-secret-1"
    await db.flush()

    stored = await db.scalar(
        text("SELECT temporary_password FROM students WHERE temporary_password IS NOT NULL")
    )
    assert stored != "Temp-secret-1"

    await db.refresh(student, attribute_names=["temporary_password"])
    assert student.temporary_password == "Temp-secret-1"
