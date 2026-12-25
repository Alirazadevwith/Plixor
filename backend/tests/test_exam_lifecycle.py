from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select
from fastapi import HTTPException

from core.dependencies import get_accessible_exam
from models.enums import ExamStatus, SubmissionStatus
from models.models import Evaluation, Exam, Submission
from routers.exams import delete_exam
from services.exam_lifecycle import process_due_exams, refresh_exam_evaluation_status


@pytest.mark.asyncio
async def test_due_exam_closes_and_creates_zero_for_absent_students(
    db, make_section, make_exam, make_student
):
    section = await make_section()
    present = await make_student(section=section)
    absent = await make_student(section=section)
    exam = await make_exam(
        section=section,
        end_time=datetime.now(timezone.utc) - timedelta(minutes=1),
    )
    in_progress = Submission(
        exam_id=exam.id,
        student_id=present.id,
        status=SubmissionStatus.in_progress,
    )
    db.add(in_progress)
    await db.flush()

    pending_ids = await process_due_exams(db)

    assert pending_ids == [in_progress.id]
    assert exam.status == ExamStatus.completed
    assert in_progress.status == SubmissionStatus.submitted
    assert in_progress.submitted_at is not None

    absent_submission = await db.scalar(
        select(Submission).where(
            Submission.exam_id == exam.id,
            Submission.student_id == absent.id,
        )
    )
    assert absent_submission is not None
    assert absent_submission.status == SubmissionStatus.evaluated
    assert absent_submission.total_score == 0
    zero_evaluation = await db.scalar(
        select(Evaluation).where(Evaluation.submission_id == absent_submission.id)
    )
    assert zero_evaluation is not None
    assert zero_evaluation.total_score == 0


@pytest.mark.asyncio
async def test_exam_becomes_evaluated_after_all_submissions_are_graded(
    db, make_exam, make_student
):
    exam = await make_exam(status=ExamStatus.completed)
    student = await make_student(section=exam.section)
    db.add(
        Submission(
            exam_id=exam.id,
            student_id=student.id,
            status=SubmissionStatus.evaluated,
            total_score=7,
        )
    )
    await db.flush()

    await refresh_exam_evaluation_status(db, exam.id)

    assert exam.status == ExamStatus.evaluated


@pytest.mark.asyncio
async def test_delete_archives_exam_without_deleting_submission_results(
    db, make_exam, make_student
):
    exam = await make_exam(status=ExamStatus.completed)
    student = await make_student(section=exam.section)
    submission = Submission(
        exam_id=exam.id,
        student_id=student.id,
        status=SubmissionStatus.evaluated,
        total_score=8,
    )
    db.add(submission)
    await db.flush()
    await db.commit()

    await delete_exam(exam, db)

    saved_exam = await db.get(Exam, exam.id)
    saved_submission = await db.get(Submission, submission.id)
    assert saved_exam is not None
    assert saved_exam.archived_at is not None
    assert saved_submission is not None
    assert saved_submission.total_score == 8


@pytest.mark.asyncio
async def test_student_cannot_open_archived_exam_by_id(db, make_exam, make_student):
    exam = await make_exam(status=ExamStatus.completed)
    student = await make_student(section=exam.section)
    exam.archived_at = datetime.now(timezone.utc)
    await db.flush()

    with pytest.raises(HTTPException):
        await get_accessible_exam(exam.id, student.user, db)