from datetime import datetime, timedelta, timezone

from core.security import create_access_token, hash_password
from models.enums import AssignmentStatus, ExamStatus, ExamType, SubmissionStatus, UserRole
from models.models import (
    Assignment,
    AssignmentSubmission,
    Evaluation,
    Exam,
    Section,
    Student,
    Submission,
    User,
)


def _headers(user):
    return {"Authorization": f"Bearer {create_access_token(data={'sub': str(user.id)})}"}


async def _world(db, status=SubmissionStatus.submitted, score=7.0):
    teacher = User(email="t@example.com", password_hash=hash_password("secret123"), role=UserRole.teacher, full_name="T")
    pupil = User(email="s@example.com", password_hash=hash_password("secret123"), role=UserRole.student, full_name="S")
    db.add_all([teacher, pupil])
    await db.flush()
    section = Section(name="A", department="CS", semester="5", teacher_id=teacher.id)
    db.add(section)
    await db.flush()
    student = Student(user_id=pupil.id, roll_number="1", section_id=section.id, department="CS", semester="5")
    db.add(student)
    now = datetime.now(timezone.utc)
    exam = Exam(
        title="Quiz", subject="DB", exam_type=ExamType.quiz, section_id=section.id, teacher_id=teacher.id,
        duration_minutes=10, total_marks=10, start_time=now - timedelta(hours=1),
        end_time=now + timedelta(hours=1), status=ExamStatus.active,
    )
    assignment = Assignment(
        title="Report", instructions="Write", total_marks=10, section_id=section.id,
        teacher_id=teacher.id, due_at=now + timedelta(days=1), status=AssignmentStatus.active,
    )
    db.add_all([exam, assignment])
    await db.flush()
    attempt = Submission(exam_id=exam.id, student_id=student.id, status=status, total_score=score, submitted_at=now)
    work = AssignmentSubmission(
        assignment_id=assignment.id, student_id=student.id, status=status,
        total_score=score, raw_score=score, submitted_at=now,
    )
    db.add_all([attempt, work])
    await db.flush()
    db.add_all([
        Evaluation(submission_id=attempt.id, total_score=score or 0, needs_review=True, review_reason="teacher only"),
        Evaluation(assignment_submission_id=work.id, total_score=score or 0, needs_review=True, review_reason="teacher only"),
    ])
    await db.commit()
    return teacher, pupil, exam, assignment, attempt, work


async def test_student_sees_provisional_marks_before_approval(client, db):
    _, pupil, _, assignment, attempt, work = await _world(db)
    headers = _headers(pupil)

    mine = (await client.get("/api/submissions/my", headers=headers)).json()
    assert mine[0]["total_score"] == 7.0 and mine[0]["awaiting_review"] is True

    for path in (f"/api/submissions/{attempt.id}/evaluation", f"/api/assignments/submissions/{work.id}/evaluation"):
        response = await client.get(path, headers=headers)
        assert response.status_code == 200, path
        assert response.json()["review_reason"] is None

    own = (await client.get(f"/api/assignments/{assignment.id}/my-submission", headers=headers)).json()
    assert own["total_score"] == 7.0
    rows = (await client.get("/api/assignments/student/results", headers=headers)).json()
    assert rows[0]["total_score"] == 7.0 and rows[0]["status"] == "submitted"


async def test_nothing_is_shown_while_grading_is_still_running(client, db):
    _, pupil, _, _, attempt, work = await _world(db, score=None)
    headers = _headers(pupil)

    mine = (await client.get("/api/submissions/my", headers=headers)).json()
    assert mine[0]["total_score"] is None and mine[0]["awaiting_review"] is False
    for path in (f"/api/submissions/{attempt.id}/evaluation", f"/api/assignments/submissions/{work.id}/evaluation"):
        assert (await client.get(path, headers=headers)).status_code == 404, path


async def test_deleted_assessments_disappear_for_students_but_are_kept(client, db):
    teacher, pupil, exam, assignment, attempt, work = await _world(db, status=SubmissionStatus.evaluated)
    assert (await client.delete(f"/api/exams/{exam.id}", headers=_headers(teacher))).status_code == 204
    assert (await client.delete(f"/api/assignments/{assignment.id}", headers=_headers(teacher))).status_code == 204

    headers = _headers(pupil)
    for path in ("/api/submissions/my", "/api/assignments/student/results", "/api/assignments/student/available"):
        assert (await client.get(path, headers=headers)).json() == [], path
    for path in (
        f"/api/submissions/{attempt.id}",
        f"/api/submissions/{attempt.id}/evaluation",
        f"/api/assignments/{assignment.id}",
        f"/api/assignments/submissions/{work.id}",
        f"/api/assignments/submissions/{work.id}/evaluation",
    ):
        assert (await client.get(path, headers=headers)).status_code in (403, 404), path
    assert (await client.get("/api/assignments", headers=_headers(teacher))).json() == []

    work_id, attempt_id = work.id, attempt.id
    db.expire_all()
    assert await db.get(AssignmentSubmission, work_id) is not None
    assert await db.get(Submission, attempt_id) is not None
