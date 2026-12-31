import csv
import io
import uuid
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, or_, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from core.config import settings
from core.database import get_db
from core.dependencies import require_admin
from core.messages import Messages
from core.security import hash_password
from models.enums import AssignmentStatus, ExamStatus, SubmissionStatus, UserRole
from models.models import (
    Assignment,
    AssignmentSubmission,
    CheatingLog,
    Evaluation,
    Exam,
    Section,
    Student,
    Submission,
    User,
)
from schemas.schemas import SafeResponseModel, UserResponse
from services.ai_service import ai_service
from services.export_service import neutralise
from services.llm_provider import describe_configuration

router = APIRouter()


class AdminUserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    full_name: str = Field(min_length=1, max_length=255)
    role: UserRole = UserRole.teacher


class AdminUserUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    role: Optional[UserRole] = None
    is_active: Optional[bool] = None
    is_approved: Optional[bool] = None


class AdminPasswordReset(BaseModel):
    new_password: str = Field(min_length=6)


class AdminOverviewResponse(BaseModel):
    users: dict
    academic: dict
    submissions: dict
    proctoring_violations: int
    ai_provider: str
    system_health: dict


class AdminGradingIssueRow(SafeResponseModel):
    id: uuid.UUID
    kind: str  # "exam" | "assignment"
    target_id: uuid.UUID
    title: str
    student_name: str
    student_email: str
    status: str
    needs_review: bool
    review_reason: Optional[str] = None
    submitted_at: Optional[datetime] = None


class AdminActivityResponse(BaseModel):
    sections: List[dict]
    exams: List[dict]
    assignments: List[dict]


class AdminProctoringLogRow(SafeResponseModel):
    id: uuid.UUID
    submission_id: uuid.UUID
    exam_id: uuid.UUID
    exam_title: str
    student_name: str
    student_email: str
    event_type: str
    event_data: str
    warning_count: int
    submission_status: str
    timestamp: datetime


class AdminAnalyticsRow(BaseModel):
    id: str
    kind: str
    title: str
    teacher_name: str
    status: str
    total_marks: float
    submission_count: int
    evaluated_count: int
    avg_score: Optional[float] = None
    avg_percent: Optional[float] = None
    pass_rate_percent: Optional[float] = None


@router.get("/overview", response_model=AdminOverviewResponse)
async def admin_overview(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    await db.execute(text("SELECT 1"))

    total_users = await db.scalar(select(func.count(User.id))) or 0
    admins = await db.scalar(select(func.count(User.id)).where(User.role == UserRole.admin)) or 0
    teachers = await db.scalar(select(func.count(User.id)).where(User.role == UserRole.teacher)) or 0
    students = await db.scalar(select(func.count(User.id)).where(User.role == UserRole.student)) or 0
    active_users = await db.scalar(select(func.count(User.id)).where(User.is_active.is_(True))) or 0

    sections_count = await db.scalar(select(func.count(Section.id))) or 0
    exams_count = await db.scalar(select(func.count(Exam.id))) or 0
    active_exams = (
        await db.scalar(select(func.count(Exam.id)).where(Exam.status == ExamStatus.active)) or 0
    )
    assignments_count = await db.scalar(select(func.count(Assignment.id)).where(Assignment.archived_at.is_(None))) or 0
    active_assignments = (
        await db.scalar(
            select(func.count(Assignment.id)).where(
                Assignment.status == AssignmentStatus.active, Assignment.archived_at.is_(None)
            )
        )
        or 0
    )

    exam_subs = await db.scalar(select(func.count(Submission.id))) or 0
    assign_subs = await db.scalar(select(func.count(AssignmentSubmission.id))) or 0

    eval_exam = (
        await db.scalar(
            select(func.count(Submission.id)).where(Submission.status == SubmissionStatus.evaluated)
        )
        or 0
    )
    eval_assign = (
        await db.scalar(
            select(func.count(AssignmentSubmission.id)).where(
                AssignmentSubmission.status == SubmissionStatus.evaluated
            )
        )
        or 0
    )

    failed_exam = (
        await db.scalar(
            select(func.count(Submission.id)).where(
                Submission.status == SubmissionStatus.grading_failed
            )
        )
        or 0
    )
    failed_assign = (
        await db.scalar(
            select(func.count(AssignmentSubmission.id)).where(
                AssignmentSubmission.status == SubmissionStatus.grading_failed
            )
        )
        or 0
    )

    needs_review = (
        await db.scalar(
            select(func.count(Evaluation.id)).where(Evaluation.needs_review.is_(True))
        )
        or 0
    )

    pending_exam = (
        await db.scalar(
            select(func.count(Submission.id)).where(Submission.status == SubmissionStatus.submitted)
        )
        or 0
    )
    pending_assign = (
        await db.scalar(
            select(func.count(AssignmentSubmission.id)).where(
                AssignmentSubmission.status == SubmissionStatus.submitted
            )
        )
        or 0
    )

    proctoring_violations = await db.scalar(select(func.count(CheatingLog.id))) or 0

    return AdminOverviewResponse(
        users={
            "total": total_users,
            "admins": admins,
            "teachers": teachers,
            "students": students,
            "active": active_users,
            "inactive": total_users - active_users,
        },
        academic={
            "sections": sections_count,
            "exams": exams_count,
            "active_exams": active_exams,
            "assignments": assignments_count,
            "active_assignments": active_assignments,
        },
        submissions={
            "total": exam_subs + assign_subs,
            "exam_submissions": exam_subs,
            "assignment_submissions": assign_subs,
            "evaluated": eval_exam + eval_assign,
            "grading_failed": failed_exam + failed_assign,
            "needs_review": needs_review,
            "pending": pending_exam + pending_assign,
        },
        proctoring_violations=proctoring_violations,
        ai_provider=describe_configuration(),
        system_health={
            "database": "connected",
            "max_upload_mb": round(settings.MAX_UPLOAD_BYTES / (1024 * 1024), 1),
            "max_pdf_pages": settings.MAX_PDF_PAGES,
            "cheating_warning_limit": settings.CHEATING_WARNING_LIMIT,
            "pass_mark_percent": round(settings.PASS_MARK_FRACTION * 100),
            "min_submission_words": settings.MIN_SUBMISSION_WORDS,
        },
    )


@router.get("/users", response_model=List[UserResponse])
async def list_users(
    role: Optional[UserRole] = Query(default=None),
    search: Optional[str] = Query(default=None),
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    query = select(User)
    if role is not None:
        query = query.where(User.role == role)
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.where(or_(User.full_name.ilike(term), User.email.ilike(term)))
    result = await db.execute(query.order_by(User.created_at.desc()))
    return list(result.scalars().all())


@router.post("/users", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def create_user(
    payload: AdminUserCreate,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    existing = await db.scalar(select(User).where(User.email == payload.email))
    if existing:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=Messages.EMAIL_TAKEN)

    user = User(
        email=str(payload.email).strip().lower(),
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        role=payload.role,
        is_active=True,
    )
    db.add(user)
    await db.flush()
    await db.refresh(user)
    return user


@router.patch("/users/{user_id}", response_model=UserResponse)
async def update_user(
    user_id: uuid.UUID,
    payload: AdminUserUpdate,
    current_admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    user = await db.scalar(select(User).where(User.id == user_id))
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=Messages.USER_NOT_FOUND)

    if user.id == current_admin.id:
        if payload.is_active is False or (
            payload.role is not None and payload.role != UserRole.admin
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=Messages.CANNOT_MODIFY_SELF,
            )

    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.role is not None:
        user.role = payload.role
    if payload.is_active is not None:
        user.is_active = payload.is_active
    if payload.is_approved is not None:
        user.is_approved = payload.is_approved

    db.add(user)
    await db.flush()
    await db.refresh(user)
    return user


@router.post("/users/{user_id}/reset-password", status_code=status.HTTP_204_NO_CONTENT)
async def reset_user_password(
    user_id: uuid.UUID,
    payload: AdminPasswordReset,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    user = await db.scalar(select(User).where(User.id == user_id))
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=Messages.USER_NOT_FOUND)

    user.password_hash = hash_password(payload.new_password)
    db.add(user)
    await db.flush()


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(
    user_id: uuid.UUID,
    current_admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    if user_id == current_admin.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=Messages.CANNOT_DELETE_SELF,
        )

    user = await db.scalar(select(User).where(User.id == user_id))
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=Messages.USER_NOT_FOUND)

    await db.delete(user)
    await db.flush()


@router.get("/grading-issues", response_model=List[AdminGradingIssueRow])
async def list_grading_issues(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    issues: List[AdminGradingIssueRow] = []

    exam_rows = await db.execute(
        select(Submission, Exam, Student, User, Evaluation)
        .join(Exam, Submission.exam_id == Exam.id)
        .join(Student, Submission.student_id == Student.id)
        .join(User, Student.user_id == User.id)
        .outerjoin(Evaluation, Evaluation.submission_id == Submission.id)
        .where(
            or_(
                Submission.status == SubmissionStatus.grading_failed,
                Evaluation.needs_review.is_(True),
            )
        )
        .order_by(Submission.submitted_at.desc())
        .limit(50)
    )
    for sub, exam, _student, user, evaluation in exam_rows.all():
        issues.append(
            AdminGradingIssueRow(
                id=sub.id,
                kind="exam",
                target_id=exam.id,
                title=exam.title,
                student_name=user.full_name,
                student_email=user.email,
                status=sub.status.value,
                needs_review=bool(evaluation.needs_review) if evaluation else False,
                review_reason=evaluation.review_reason if evaluation else None,
                submitted_at=sub.submitted_at,
            )
        )

    assign_rows = await db.execute(
        select(AssignmentSubmission, Assignment, Student, User, Evaluation)
        .join(Assignment, AssignmentSubmission.assignment_id == Assignment.id)
        .join(Student, AssignmentSubmission.student_id == Student.id)
        .join(User, Student.user_id == User.id)
        .outerjoin(Evaluation, Evaluation.assignment_submission_id == AssignmentSubmission.id)
        .where(
            Assignment.archived_at.is_(None),
            or_(
                AssignmentSubmission.status == SubmissionStatus.grading_failed,
                Evaluation.needs_review.is_(True),
            )
        )
        .order_by(AssignmentSubmission.submitted_at.desc())
        .limit(50)
    )
    for sub, assignment, _student, user, evaluation in assign_rows.all():
        issues.append(
            AdminGradingIssueRow(
                id=sub.id,
                kind="assignment",
                target_id=assignment.id,
                title=assignment.title,
                student_name=user.full_name,
                student_email=user.email,
                status=sub.status.value,
                needs_review=bool(evaluation.needs_review) if evaluation else False,
                review_reason=evaluation.review_reason if evaluation else None,
                submitted_at=sub.submitted_at,
            )
        )

    return issues


@router.post("/regrade-failed")
async def regrade_all_failed(
    background_tasks: BackgroundTasks,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    failed_exams = list(
        (
            await db.execute(
                select(Submission).where(Submission.status == SubmissionStatus.grading_failed)
            )
        )
        .scalars()
        .all()
    )
    for sub in failed_exams:
        stale = await db.execute(select(Evaluation).where(Evaluation.submission_id == sub.id))
        for row in stale.scalars().all():
            await db.delete(row)
        sub.status = SubmissionStatus.submitted
        sub.total_score = None
        db.add(sub)

    failed_assigns = list(
        (
            await db.execute(
                select(AssignmentSubmission).where(
                    AssignmentSubmission.status == SubmissionStatus.grading_failed
                )
            )
        )
        .scalars()
        .all()
    )
    for sub in failed_assigns:
        stale = await db.execute(
            select(Evaluation).where(Evaluation.assignment_submission_id == sub.id)
        )
        for row in stale.scalars().all():
            await db.delete(row)
        sub.status = SubmissionStatus.submitted
        sub.raw_score = None
        sub.total_score = None
        db.add(sub)

    await db.flush()

    for sub in failed_exams:
        background_tasks.add_task(ai_service.evaluate_submission, sub.id)
    for sub in failed_assigns:
        background_tasks.add_task(ai_service.evaluate_assignment_submission, sub.id)

    return {
        "scheduled_exams": len(failed_exams),
        "scheduled_assignments": len(failed_assigns),
        "total_scheduled": len(failed_exams) + len(failed_assigns),
    }


@router.post("/grading-issues/{kind}/{submission_id}/retry")
async def retry_single_grading_issue(
    kind: str,
    submission_id: uuid.UUID,
    background_tasks: BackgroundTasks,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    if kind == "exam":
        sub = await db.scalar(select(Submission).where(Submission.id == submission_id))
        if not sub:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail=Messages.SUBMISSION_NOT_FOUND
            )
        if sub.status == SubmissionStatus.evaluated:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST, detail=Messages.ALREADY_GRADED
            )
        stale = await db.execute(select(Evaluation).where(Evaluation.submission_id == sub.id))
        for row in stale.scalars().all():
            await db.delete(row)
        sub.status = SubmissionStatus.submitted
        sub.total_score = None
        db.add(sub)
        await db.flush()
        background_tasks.add_task(ai_service.evaluate_submission, sub.id)
        return {"scheduled": 1}

    if kind == "assignment":
        sub = await db.scalar(
            select(AssignmentSubmission).where(AssignmentSubmission.id == submission_id)
        )
        if not sub:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail=Messages.SUBMISSION_NOT_FOUND
            )
        if sub.status == SubmissionStatus.evaluated:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST, detail=Messages.ALREADY_GRADED
            )
        stale = await db.execute(
            select(Evaluation).where(Evaluation.assignment_submission_id == sub.id)
        )
        for row in stale.scalars().all():
            await db.delete(row)
        sub.status = SubmissionStatus.submitted
        sub.raw_score = None
        sub.total_score = None
        db.add(sub)
        await db.flush()
        background_tasks.add_task(ai_service.evaluate_assignment_submission, sub.id)
        return {"scheduled": 1}

    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=Messages.SUBMISSION_NOT_FOUND)


@router.get("/proctoring-logs", response_model=List[AdminProctoringLogRow])
async def list_proctoring_logs(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    rows = await db.execute(
        select(CheatingLog, Submission, Exam, Student, User)
        .join(Submission, CheatingLog.submission_id == Submission.id)
        .join(Exam, Submission.exam_id == Exam.id)
        .join(Student, Submission.student_id == Student.id)
        .join(User, Student.user_id == User.id)
        .order_by(CheatingLog.timestamp.desc())
        .limit(100)
    )
    return [
        AdminProctoringLogRow(
            id=log.id,
            submission_id=sub.id,
            exam_id=exam.id,
            exam_title=exam.title,
            student_name=user.full_name,
            student_email=user.email,
            event_type=log.event_type,
            event_data=log.event_data,
            warning_count=log.warning_count,
            submission_status=sub.status.value,
            timestamp=log.timestamp,
        )
        for log, sub, exam, _student, user in rows.all()
    ]


async def _compute_platform_analytics(db: AsyncSession) -> List[AdminAnalyticsRow]:
    rows: List[AdminAnalyticsRow] = []

    exam_rows = await db.execute(
        select(Exam, User.full_name)
        .join(User, Exam.teacher_id == User.id)
        .order_by(Exam.created_at.desc())
    )
    for exam, teacher_name in exam_rows.all():
        subs = list(
            (await db.execute(select(Submission).where(Submission.exam_id == exam.id)))
            .scalars()
            .all()
        )
        evaluated = [
            s for s in subs if s.status == SubmissionStatus.evaluated and s.total_score is not None
        ]
        avg_score = (
            round(sum(s.total_score for s in evaluated) / len(evaluated), 2)
            if evaluated
            else None
        )
        avg_percent = (
            round((avg_score / exam.total_marks) * 100, 1)
            if avg_score is not None and exam.total_marks > 0
            else None
        )
        pass_threshold = exam.total_marks * settings.PASS_MARK_FRACTION
        pass_rate = (
            round(
                (sum(1 for s in evaluated if s.total_score >= pass_threshold) / len(evaluated))
                * 100,
                1,
            )
            if evaluated
            else None
        )
        rows.append(
            AdminAnalyticsRow(
                id=str(exam.id),
                kind="exam",
                title=exam.title,
                teacher_name=teacher_name,
                status=exam.status.value,
                total_marks=exam.total_marks,
                submission_count=len(subs),
                evaluated_count=len(evaluated),
                avg_score=avg_score,
                avg_percent=avg_percent,
                pass_rate_percent=pass_rate,
            )
        )

    assign_rows = await db.execute(
        select(Assignment, User.full_name)
        .join(User, Assignment.teacher_id == User.id)
        .where(Assignment.archived_at.is_(None))
        .order_by(Assignment.created_at.desc())
    )
    for assign, teacher_name in assign_rows.all():
        subs = list(
            (
                await db.execute(
                    select(AssignmentSubmission).where(
                        AssignmentSubmission.assignment_id == assign.id
                    )
                )
            )
            .scalars()
            .all()
        )
        evaluated = [
            s for s in subs if s.status == SubmissionStatus.evaluated and s.total_score is not None
        ]
        avg_score = (
            round(sum(s.total_score for s in evaluated) / len(evaluated), 2)
            if evaluated
            else None
        )
        avg_percent = (
            round((avg_score / assign.total_marks) * 100, 1)
            if avg_score is not None and assign.total_marks > 0
            else None
        )
        pass_threshold = assign.total_marks * settings.PASS_MARK_FRACTION
        pass_rate = (
            round(
                (sum(1 for s in evaluated if s.total_score >= pass_threshold) / len(evaluated))
                * 100,
                1,
            )
            if evaluated
            else None
        )
        rows.append(
            AdminAnalyticsRow(
                id=str(assign.id),
                kind="assignment",
                title=assign.title,
                teacher_name=teacher_name,
                status=assign.status.value,
                total_marks=assign.total_marks,
                submission_count=len(subs),
                evaluated_count=len(evaluated),
                avg_score=avg_score,
                avg_percent=avg_percent,
                pass_rate_percent=pass_rate,
            )
        )

    return rows


@router.get("/analytics", response_model=List[AdminAnalyticsRow])
async def list_platform_analytics(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    return await _compute_platform_analytics(db)


@router.get("/analytics/export")
async def export_platform_analytics(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    rows = await _compute_platform_analytics(db)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Type",
            "Title",
            "Teacher",
            "Status",
            "Total Marks",
            "Submissions",
            "Evaluated",
            "Avg Score",
            "Avg %",
            "Pass Rate %",
        ]
    )
    for r in rows:
        writer.writerow(
            [
                neutralise(r.kind),
                neutralise(r.title),
                neutralise(r.teacher_name),
                neutralise(r.status),
                r.total_marks,
                r.submission_count,
                r.evaluated_count,
                r.avg_score if r.avg_score is not None else "",
                r.avg_percent if r.avg_percent is not None else "",
                r.pass_rate_percent if r.pass_rate_percent is not None else "",
            ]
        )
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="plixor-platform-report.csv"'},
    )


@router.post("/exams/{exam_id}/close")
async def close_exam_as_admin(
    exam_id: uuid.UUID,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    exam = await db.scalar(select(Exam).where(Exam.id == exam_id))
    if not exam:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=Messages.EXAM_NOT_FOUND)
    exam.status = ExamStatus.completed
    db.add(exam)
    await db.flush()
    return {"id": str(exam.id), "status": exam.status.value}


@router.get("/activity", response_model=AdminActivityResponse)
async def list_platform_activity(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    sec_rows = await db.execute(
        select(Section, User.full_name)
        .join(User, Section.teacher_id == User.id)
        .order_by(Section.created_at.desc())
        .limit(50)
    )
    sections = [
        {
            "id": str(sec.id),
            "name": sec.name,
            "department": sec.department,
            "subject": sec.subject,
            "semester": sec.semester,
            "teacher_name": teacher_name,
        }
        for sec, teacher_name in sec_rows.all()
    ]

    exam_rows = await db.execute(
        select(Exam, User.full_name)
        .join(User, Exam.teacher_id == User.id)
        .order_by(Exam.created_at.desc())
        .limit(50)
    )
    exams = [
        {
            "id": str(ex.id),
            "title": ex.title,
            "subject": ex.subject,
            "status": ex.status.value,
            "total_marks": ex.total_marks,
            "teacher_name": teacher_name,
        }
        for ex, teacher_name in exam_rows.all()
    ]

    assign_rows = await db.execute(
        select(Assignment, User.full_name)
        .join(User, Assignment.teacher_id == User.id)
        .where(Assignment.archived_at.is_(None))
        .order_by(Assignment.created_at.desc())
        .limit(50)
    )
    assignments = [
        {
            "id": str(a.id),
            "title": a.title,
            "status": a.status.value,
            "total_marks": a.total_marks,
            "teacher_name": teacher_name,
        }
        for a, teacher_name in assign_rows.all()
    ]

    return AdminActivityResponse(sections=sections, exams=exams, assignments=assignments)
