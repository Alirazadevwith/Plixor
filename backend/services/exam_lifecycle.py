import asyncio
import logging
import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from models.enums import AssignmentStatus, ExamStatus, SubmissionStatus
from models.models import Assignment, AssignmentSubmission, Evaluation, Exam, Student, Submission

logger = logging.getLogger(__name__)


async def refresh_exam_evaluation_status(db: AsyncSession, exam_id: uuid.UUID) -> None:
    exam = await db.get(Exam, exam_id)
    if exam is None or exam.status != ExamStatus.completed:
        return

    unfinished = await db.scalar(
        select(Submission.id)
        .where(
            Submission.exam_id == exam_id,
            Submission.status != SubmissionStatus.evaluated,
        )
        .limit(1)
    )
    if unfinished is None:
        exam.status = ExamStatus.evaluated
        db.add(exam)


async def process_due_exams(db: AsyncSession) -> list[uuid.UUID]:
    from datetime import datetime, timezone

    now = datetime.now(timezone.utc)
    due_exams = (
        await db.scalars(
            select(Exam)
            .where(Exam.status == ExamStatus.active, Exam.end_time <= now)
            .with_for_update(skip_locked=True)
        )
    ).all()

    for exam in due_exams:
        exam.status = ExamStatus.completed
        students = (
            await db.scalars(select(Student).where(Student.section_id == exam.section_id))
        ).all()
        submissions = (
            await db.scalars(select(Submission).where(Submission.exam_id == exam.id))
        ).all()
        by_student = {submission.student_id: submission for submission in submissions}

        for student in students:
            submission = by_student.get(student.id)
            if submission is None:
                submission = Submission(
                    exam_id=exam.id,
                    student_id=student.id,
                    started_at=now,
                    submitted_at=now,
                    status=SubmissionStatus.evaluated,
                    total_score=0.0,
                )
                db.add(submission)
                await db.flush()
                db.add(Evaluation(submission_id=submission.id, total_score=0.0))
            elif submission.status == SubmissionStatus.in_progress:
                submission.status = SubmissionStatus.submitted
                submission.submitted_at = now
                db.add(submission)

    await db.flush()

    for exam in due_exams:
        await refresh_exam_evaluation_status(db, exam.id)

    pending_ids = (
        await db.scalars(
            select(Submission.id)
            .join(Exam, Submission.exam_id == Exam.id)
            .outerjoin(Evaluation, Evaluation.submission_id == Submission.id)
            .where(
                Exam.status == ExamStatus.completed,
                Submission.status == SubmissionStatus.submitted,
                Evaluation.id.is_(None),
            )
        )
    ).all()
    return list(dict.fromkeys(pending_ids))


async def process_due_assignments(db: AsyncSession) -> int:
    from datetime import datetime, timezone
    from sqlalchemy import func

    now = datetime.now(timezone.utc)
    assignments = (
        await db.scalars(
            select(Assignment)
            .where(
                Assignment.status == AssignmentStatus.active,
                func.coalesce(Assignment.cutoff_at, Assignment.due_at) <= now,
            )
            .with_for_update(skip_locked=True)
        )
    ).all()

    for assignment in assignments:
        assignment.status = AssignmentStatus.closed
        db.add(assignment)

        students = (
            await db.scalars(select(Student).where(Student.section_id == assignment.section_id))
        ).all()
        submissions = (
            await db.scalars(
                select(AssignmentSubmission).where(
                    AssignmentSubmission.assignment_id == assignment.id
                )
            )
        ).all()
        by_student = {submission.student_id: submission for submission in submissions}

        for student in students:
            submission = by_student.get(student.id)
            if submission is None:
                submission = AssignmentSubmission(
                    assignment_id=assignment.id,
                    student_id=student.id,
                    submitted_at=now,
                    status=SubmissionStatus.evaluated,
                    raw_score=0.0,
                    total_score=0.0,
                )
                db.add(submission)
                await db.flush()
                db.add(Evaluation(assignment_submission_id=submission.id, total_score=0.0))
            elif submission.status == SubmissionStatus.in_progress:
                submission.status = SubmissionStatus.evaluated
                submission.submitted_at = now
                submission.raw_score = 0.0
                submission.total_score = 0.0
                db.add(submission)
                db.add(Evaluation(assignment_submission_id=submission.id, total_score=0.0))

    await db.flush()
    return len(assignments)


async def exam_lifecycle_worker() -> None:
    from core.database import AsyncSessionLocal
    from services.ai_service import ai_service
    from services.grading_queue import grading_queue

    while True:
        try:
            async with AsyncSessionLocal() as db:
                pending_ids = await process_due_exams(db)
                await process_due_assignments(db)
                await db.commit()

            for submission_id in pending_ids or []:
                grading_queue.spawn(ai_service.evaluate_submission(submission_id))
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Exam lifecycle processing failed")

        await asyncio.sleep(15)