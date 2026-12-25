from datetime import datetime, timedelta, timezone

from models.enums import SubmissionStatus
from models.models import Submission
from tests.conftest import auth_headers


async def test_saving_an_answer_after_the_window_closes_is_rejected(
    db, client, make_submission, make_question, make_exam
):
    now = datetime.now(timezone.utc)
    exam = await make_exam(
        start_time=now - timedelta(hours=3),
        end_time=now - timedelta(minutes=5),
    )
    sub = await make_submission(exam=exam)
    question = await make_question(exam=exam)

    res = await client.post(
        f"/api/submissions/{sub.id}/save-answer",
        json={"question_id": str(question.id), "answer_text": "late answer"},
        headers=auth_headers(sub.student.user),
    )

    assert res.status_code == 400


async def test_saving_an_answer_after_the_duration_runs_out_is_rejected(
    db, client, make_submission, make_question, make_exam
):
    now = datetime.now(timezone.utc)
    exam = await make_exam(
        duration_minutes=60,
        start_time=now - timedelta(hours=4),
        end_time=now + timedelta(hours=4),
    )
    sub = await make_submission(exam=exam)
    sub.started_at = now - timedelta(minutes=90)
    await db.flush()
    question = await make_question(exam=exam)

    res = await client.post(
        f"/api/submissions/{sub.id}/save-answer",
        json={"question_id": str(question.id), "answer_text": "overtime"},
        headers=auth_headers(sub.student.user),
    )

    assert res.status_code == 400


async def test_saving_an_answer_inside_the_window_still_works(
    db, client, make_submission, make_question
):
    sub = await make_submission()
    question = await make_question(exam=sub.exam)

    res = await client.post(
        f"/api/submissions/{sub.id}/save-answer",
        json={"question_id": str(question.id), "answer_text": "on time"},
        headers=auth_headers(sub.student.user),
    )

    assert res.status_code == 200


async def test_handing_in_late_is_still_accepted(db, client, make_submission, make_exam):
    now = datetime.now(timezone.utc)
    exam = await make_exam(
        start_time=now - timedelta(hours=3),
        end_time=now - timedelta(minutes=5),
    )
    sub = await make_submission(exam=exam)

    res = await client.post(
        f"/api/submissions/{sub.id}/submit",
        json={},
        headers=auth_headers(sub.student.user),
    )

    assert res.status_code == 200
    await db.refresh(sub)
    assert sub.status != SubmissionStatus.in_progress


async def test_saving_an_answer_for_another_exams_question_is_rejected(
    db, client, make_submission, make_question, make_exam
):
    sub = await make_submission()
    other_exam = await make_exam()
    foreign_question = await make_question(exam=other_exam)

    res = await client.post(
        f"/api/submissions/{sub.id}/save-answer",
        json={"question_id": str(foreign_question.id), "answer_text": "wrong exam"},
        headers=auth_headers(sub.student.user),
    )

    assert res.status_code == 404


async def test_start_reports_the_deadline_the_server_will_enforce(
    db, client, make_exam, make_student
):
    now = datetime.now(timezone.utc)
    exam = await make_exam(
        duration_minutes=30,
        start_time=now - timedelta(minutes=1),
        end_time=now + timedelta(hours=5),
    )
    student = await make_student(section=exam.section)

    res = await client.post(
        f"/api/submissions/start/{exam.id}",
        headers=auth_headers(student.user),
    )

    assert res.status_code == 200
    expires_at = datetime.fromisoformat(res.json()["expires_at"])
    assert timedelta(minutes=29) < expires_at - now < timedelta(minutes=31)


async def test_start_before_scheduled_time_is_rejected(client, make_exam, make_student):
    now = datetime.now(timezone.utc)
    exam = await make_exam(
        start_time=now + timedelta(minutes=5),
        end_time=now + timedelta(hours=1),
    )
    student = await make_student(section=exam.section)

    res = await client.post(
        f"/api/submissions/start/{exam.id}",
        headers=auth_headers(student.user),
    )

    assert res.status_code == 400


async def test_deadline_is_capped_by_the_window_not_the_duration(
    db, client, make_exam, make_student
):
    now = datetime.now(timezone.utc)
    exam = await make_exam(
        duration_minutes=60,
        start_time=now - timedelta(minutes=1),
        end_time=now + timedelta(minutes=10),
    )
    student = await make_student(section=exam.section)

    res = await client.post(
        f"/api/submissions/start/{exam.id}",
        headers=auth_headers(student.user),
    )

    expires_at = datetime.fromisoformat(res.json()["expires_at"])
    assert expires_at - now < timedelta(minutes=11)
