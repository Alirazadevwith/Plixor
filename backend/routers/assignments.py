import io
import uuid
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    HTTPException,
    UploadFile,
    status,
)
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from core.database import get_db
from core.dependencies import (
    get_accessible_assignment,
    get_accessible_assignment_submission,
    get_current_student,
    get_current_user,
    get_owned_assignment,
    require_teacher,
)
from core.config import settings
from core.messages import Messages, upload_insufficient_text, upload_message, upload_too_large
from models.enums import (
    AssignmentStatus,
    ExamStatus,
    ExamType,
    ExtractionStatus,
    SubmissionStatus,
    UserRole,
)
from models.models import (
    AnswerAttachment,
    Assignment,
    AssignmentSubmission,
    CriterionScore,
    Evaluation,
    Exam,
    RubricCriterion,
    Section,
    Student,
    User,
)
from schemas.schemas import (
    AssignmentCreate,
    AssignmentCriteriaReplace,
    AssignmentCriteriaTextEdit,
    AssignmentDocumentResponse,
    AssignmentFileResponse,
    AssignmentPublishResponse,
    AssignmentRegradeAllResponse,
    AssignmentResponse,
    AssignmentRosterRow,
    AssignmentSubmissionResponse,
    AssignmentEvaluationResponse,
    OverrideRequest,
    StudentAssignmentListRow,
    StudentAssignmentResultRow,
)
from routers.uploads import content_disposition, read_within_limit
from services.ai_service import ai_service
from services.answer_resolution import GRADEABLE_STATUSES
from services.document_service import DIRECT_MODEL_MIME_TYPES, extract_text

router = APIRouter()

MARK_TOLERANCE = 0.01


async def _load_with_criteria(assignment_id: uuid.UUID, db: AsyncSession) -> Assignment:
    result = await db.execute(
        select(Assignment)
        .where(Assignment.id == assignment_id)
        .options(selectinload(Assignment.criteria), selectinload(Assignment.brief))
        .execution_options(populate_existing=True)
    )
    return result.scalar_one()


async def _criteria_total(assignment_id: uuid.UUID, db: AsyncSession) -> float:
    total = await db.scalar(
        select(func.coalesce(func.sum(RubricCriterion.marks), 0.0)).where(
            RubricCriterion.assignment_id == assignment_id
        )
    )
    return float(total or 0.0)


async def _has_graded_submission(assignment_id: uuid.UUID, db: AsyncSession) -> bool:
    graded = await db.scalar(
        select(func.count(AssignmentSubmission.id)).where(
            AssignmentSubmission.assignment_id == assignment_id,
            AssignmentSubmission.status == SubmissionStatus.evaluated,
        )
    )
    return bool(graded)


async def validate_assignment_is_publishable(
    assignment: Assignment, db: AsyncSession
) -> List[str]:
    if not assignment.instructions.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=Messages.ASSIGNMENT_NEEDS_INSTRUCTIONS,
        )

    total = await _criteria_total(assignment.id, db)
    if total <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=Messages.ASSIGNMENT_NEEDS_CRITERIA,
        )

    if abs(total - assignment.total_marks) > MARK_TOLERANCE:
        return [
            f"The marking criteria add up to {total:g} marks but the assignment "
            f"is worth {assignment.total_marks:g}. Marks will be scaled to "
            f"{assignment.total_marks:g}."
        ]
    return []


@router.get("", response_model=List[AssignmentResponse])
async def list_assignments(
    current_user: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
):
    query = select(Assignment).options(selectinload(Assignment.criteria))
    if current_user.role != UserRole.admin:
        query = query.where(Assignment.teacher_id == current_user.id)
    result = await db.execute(query.order_by(Assignment.created_at.desc()))
    return list(result.scalars().all())


@router.post("", response_model=AssignmentResponse, status_code=status.HTTP_201_CREATED)
async def create_assignment(
    payload: AssignmentCreate,
    current_user: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
):
    section = await db.scalar(select(Section).where(Section.id == payload.section_id))
    if not section:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=Messages.SECTION_NOT_FOUND
        )
    if current_user.role != UserRole.admin and section.teacher_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail=Messages.NO_ACCESS_SECTION
        )

    assignment = Assignment(
        title=payload.title,
        instructions=payload.instructions,
        model_answer=payload.model_answer,
        total_marks=payload.total_marks,
        section_id=payload.section_id,
        teacher_id=current_user.id,
        due_at=payload.due_at,
        cutoff_at=payload.cutoff_at,
        status=AssignmentStatus.active,
    )
    if _submission_window_closed(assignment):
        assignment.status = AssignmentStatus.closed
    db.add(assignment)
    await db.flush()
    return await _load_with_criteria(assignment.id, db)


@router.get("/{id}", response_model=AssignmentResponse)
async def get_assignment(
    current_user: User = Depends(get_current_user),
    assignment: Assignment = Depends(get_accessible_assignment),
    db: AsyncSession = Depends(get_db),
):
    loaded = await _load_with_criteria(assignment.id, db)
    response = AssignmentResponse.model_validate(loaded)
    if current_user.role == UserRole.student:
        response.model_answer = None
        for criterion in response.criteria:
            criterion.keywords = ""
    return response


@router.put("/{id}", response_model=AssignmentResponse)
async def update_assignment(
    payload: AssignmentCreate,
    assignment: Assignment = Depends(get_owned_assignment),
    db: AsyncSession = Depends(get_db),
):
    locked = assignment.status != AssignmentStatus.draft
    if locked and (
        payload.instructions != assignment.instructions
        or abs(payload.total_marks - assignment.total_marks) > MARK_TOLERANCE
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=Messages.ASSIGNMENT_LOCKED_ONCE_ACTIVE,
        )

    assignment.title = payload.title
    assignment.model_answer = payload.model_answer
    old_deadline = _as_utc(assignment.cutoff_at or assignment.due_at)
    new_deadline = _as_utc(payload.cutoff_at or payload.due_at)
    now = datetime.now(timezone.utc)
    assignment.due_at = payload.due_at
    assignment.cutoff_at = payload.cutoff_at
    if assignment.status == AssignmentStatus.active and new_deadline <= now:
        assignment.status = AssignmentStatus.closed
    elif (
        assignment.status == AssignmentStatus.closed
        and new_deadline > old_deadline
        and new_deadline > now
    ):
        assignment.status = AssignmentStatus.active
    if not locked:
        assignment.instructions = payload.instructions
        assignment.total_marks = payload.total_marks
        assignment.section_id = payload.section_id
    db.add(assignment)
    await db.flush()
    return await _load_with_criteria(assignment.id, db)


@router.delete("/{id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_assignment(
    assignment: Assignment = Depends(get_owned_assignment),
    db: AsyncSession = Depends(get_db),
):
    await db.delete(assignment)
    await db.flush()


@router.put("/{id}/criteria", response_model=AssignmentResponse)
async def replace_criteria(
    payload: AssignmentCriteriaReplace,
    assignment: Assignment = Depends(get_owned_assignment),
    db: AsyncSession = Depends(get_db),
):
    if await _has_graded_submission(assignment.id, db):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=Messages.ASSIGNMENT_RUBRIC_LOCKED,
        )

    existing = await db.execute(
        select(RubricCriterion).where(RubricCriterion.assignment_id == assignment.id)
    )
    for criterion in existing.scalars().all():
        await db.delete(criterion)
    await db.flush()

    for item in payload.criteria:
        db.add(
            RubricCriterion(
                assignment_id=assignment.id,
                criterion_name=item.criterion_name,
                description=item.description,
                keywords=item.keywords,
                marks=item.marks,
                weight=item.weight,
            )
        )
    await db.flush()
    return await _load_with_criteria(assignment.id, db)


@router.patch("/{id}/criteria", response_model=AssignmentResponse)
async def edit_criteria_text(
    payload: AssignmentCriteriaTextEdit,
    assignment: Assignment = Depends(get_owned_assignment),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(RubricCriterion).where(RubricCriterion.assignment_id == assignment.id)
    )
    by_id = {criterion.id: criterion for criterion in result.scalars().all()}

    for edit in payload.edits:
        criterion = by_id.get(edit.id)
        if not criterion:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=Messages.QUESTION_NOT_FOUND,
            )
        if edit.criterion_name is not None:
            criterion.criterion_name = edit.criterion_name
        if edit.description is not None:
            criterion.description = edit.description
        db.add(criterion)

    await db.flush()
    return await _load_with_criteria(assignment.id, db)


@router.post("/{id}/generate-rubric", response_model=AssignmentResponse)
async def generate_rubric(
    assignment: Assignment = Depends(get_owned_assignment),
    db: AsyncSession = Depends(get_db),
):
    rubric_source = assignment.model_answer
    if not rubric_source:
        brief = await db.scalar(
            select(AnswerAttachment).where(AnswerAttachment.assignment_id == assignment.id)
        )
        rubric_source = (brief.extracted_text if brief else None) or assignment.instructions

    if await _has_graded_submission(assignment.id, db):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=Messages.ASSIGNMENT_RUBRIC_LOCKED,
        )

    generated = await ai_service.generate_rubric(
        question_text=assignment.instructions,
        model_answer=rubric_source,
        marks=assignment.total_marks,
    )

    existing = await db.execute(
        select(RubricCriterion).where(RubricCriterion.assignment_id == assignment.id)
    )
    for criterion in existing.scalars().all():
        await db.delete(criterion)
    await db.flush()

    for item in generated:
        db.add(
            RubricCriterion(
                assignment_id=assignment.id,
                criterion_name=item.criterion_name,
                description=item.description,
                keywords=item.keywords,
                marks=item.marks,
                weight=item.weight,
            )
        )
    await db.flush()
    return await _load_with_criteria(assignment.id, db)


@router.post("/{id}/publish", response_model=AssignmentPublishResponse)
async def publish_assignment(
    assignment: Assignment = Depends(get_owned_assignment),
    db: AsyncSession = Depends(get_db),
):
    warnings = await validate_assignment_is_publishable(assignment, db)
    assignment.status = AssignmentStatus.active
    if _submission_window_closed(assignment):
        assignment.status = AssignmentStatus.closed
    db.add(assignment)
    await db.flush()
    return AssignmentPublishResponse(
        id=assignment.id, status=assignment.status, warnings=warnings
    )


@router.post("/{id}/close", response_model=AssignmentResponse)
async def close_assignment(
    assignment: Assignment = Depends(get_owned_assignment),
    db: AsyncSession = Depends(get_db),
):
    assignment.status = AssignmentStatus.closed
    db.add(assignment)
    await db.flush()
    return await _load_with_criteria(assignment.id, db)


def _document_response(attachment) -> AssignmentDocumentResponse:
    response = AssignmentDocumentResponse.model_validate(attachment)
    response.extracted_text = attachment.extracted_text
    return response


def _submission_response(submission: AssignmentSubmission) -> AssignmentSubmissionResponse:
    response = AssignmentSubmissionResponse.model_validate(submission)
    if submission.attachment is not None:
        response.document = _document_response(submission.attachment)
    return response


async def _load_submission(
    assignment_id: uuid.UUID, student_id: uuid.UUID, db: AsyncSession
) -> Optional[AssignmentSubmission]:
    return await db.scalar(
        select(AssignmentSubmission)
        .where(
            AssignmentSubmission.assignment_id == assignment_id,
            AssignmentSubmission.student_id == student_id,
        )
        .options(selectinload(AssignmentSubmission.attachment))
        .execution_options(populate_existing=True)
    )


def _state_of(submission: Optional[AssignmentSubmission]) -> str:
    if submission is None:
        return "not_started"
    if submission.status == SubmissionStatus.in_progress:
        return "draft" if submission.attachment is not None else "not_started"
    return submission.status.value


def _as_utc(moment: datetime) -> datetime:
    return moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)


def _submission_window_closed(assignment: Assignment, now: Optional[datetime] = None) -> bool:
    if assignment.status != AssignmentStatus.active:
        return True
    deadline = assignment.cutoff_at or assignment.due_at
    return _as_utc(now or datetime.now(timezone.utc)) > _as_utc(deadline)


@router.get("/student/available", response_model=List[StudentAssignmentListRow])
async def list_available_assignments(
    student: Student = Depends(get_current_student),
    db: AsyncSession = Depends(get_db),
):
    legacy_exams = await db.execute(
        select(Exam).where(
            Exam.section_id == student.section_id,
            Exam.exam_type.in_([ExamType.cp, ExamType.assignment]),
        )
    )
    for exam in legacy_exams.scalars().all():
        existing = await db.scalar(select(Assignment).where(Assignment.id == exam.id))
        if existing is None:
            db.add(
                Assignment(
                    id=exam.id,
                    title=exam.title,
                    instructions=exam.subject or "Practice assignment",
                    model_answer=None,
                    total_marks=exam.total_marks,
                    section_id=exam.section_id,
                    teacher_id=exam.teacher_id,
                    due_at=exam.end_time,
                    cutoff_at=None,
                    status=AssignmentStatus.active,
                    created_at=exam.created_at,
                )
            )
    await db.flush()

    result = await db.execute(
        select(Assignment)
        .where(
            Assignment.section_id == student.section_id,
            Assignment.status != AssignmentStatus.draft,
        )
        .order_by(Assignment.due_at)
    )
    assignments = list(result.scalars().all())

    rows = []
    for assignment in assignments:
        submission = await _load_submission(assignment.id, student.id, db)
        state = _state_of(submission)
        if state in ("not_started", "draft") and _submission_window_closed(assignment):
            state = "closed"
        rows.append(
            StudentAssignmentListRow(
                id=assignment.id,
                title=assignment.title,
                total_marks=assignment.total_marks,
                due_at=assignment.due_at,
                cutoff_at=assignment.cutoff_at,
                status=assignment.status,
                state=state,
                is_late=bool(submission.is_late) if submission else False,
                total_score=submission.total_score if submission else None,
            )
        )
    return rows


@router.get("/student/results", response_model=List[StudentAssignmentResultRow])
async def list_student_assignment_results(
    student: Student = Depends(get_current_student),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(AssignmentSubmission, Evaluation)
        .join(Assignment, AssignmentSubmission.assignment_id == Assignment.id)
        .outerjoin(
            Evaluation,
            Evaluation.assignment_submission_id == AssignmentSubmission.id,
        )
        .options(selectinload(AssignmentSubmission.assignment))
        .where(
            AssignmentSubmission.student_id == student.id,
        )
        .order_by(AssignmentSubmission.submitted_at.desc())
    )
    rows = []
    for submission, evaluation in result.all():
        if submission.status == SubmissionStatus.in_progress and evaluation is None:
            continue
        assignment = submission.assignment
        display_status = submission.status
        display_score = submission.total_score
        if evaluation is not None:
            display_status = SubmissionStatus.evaluated
            display_score = (
                submission.total_score
                if submission.total_score is not None
                else evaluation.total_score
            )
        rows.append(
            StudentAssignmentResultRow(
                id=submission.id,
                assignment_id=assignment.id,
                status=display_status,
                submitted_at=submission.submitted_at,
                total_score=display_score,
                assignment={"title": assignment.title, "total_marks": assignment.total_marks},
            )
        )
    return rows


@router.post(
    "/{id}/document",
    response_model=AssignmentDocumentResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_assignment_document(
    file: UploadFile = File(...),
    assignment: Assignment = Depends(get_accessible_assignment),
    student: Student = Depends(get_current_student),
    db: AsyncSession = Depends(get_db),
):
    if assignment.status != AssignmentStatus.active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=Messages.ASSIGNMENT_NOT_OPEN
        )
    if _submission_window_closed(assignment):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=Messages.ASSIGNMENT_CLOSED_FOR_SUBMISSIONS,
        )

    submission = await _load_submission(assignment.id, student.id, db)
    if submission is not None and submission.status != SubmissionStatus.in_progress:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=Messages.ASSIGNMENT_ALREADY_TURNED_IN,
        )

    data = await read_within_limit(file, settings.MAX_UPLOAD_BYTES)
    if data is None:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=upload_too_large(settings.MAX_UPLOAD_BYTES),
        )

    result = await extract_text(file.filename or "upload", data)

    fallback_eligible = (
        result.status == ExtractionStatus.no_text
        and result.detected_type in DIRECT_MODEL_MIME_TYPES
        and len(data) > 0
    )

    if result.status not in GRADEABLE_STATUSES and not fallback_eligible:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=result.error or upload_message(result.status.value),
        )

    if not fallback_eligible and result.word_count < settings.MIN_SUBMISSION_WORDS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=upload_insufficient_text(
                result.word_count, settings.MIN_SUBMISSION_WORDS
            ),
        )

    if submission is None:
        submission = AssignmentSubmission(
            assignment_id=assignment.id,
            student_id=student.id,
            status=SubmissionStatus.in_progress,
        )
        db.add(submission)
        await db.flush()

    existing = await db.scalar(
        select(AnswerAttachment).where(
            AnswerAttachment.assignment_submission_id == submission.id
        )
    )
    if existing is not None:
        await db.delete(existing)
        await db.flush()

    attachment = AnswerAttachment(
        assignment_submission_id=submission.id,
        filename=file.filename or "upload",
        content_type=result.detected_type or "application/octet-stream",
        size_bytes=len(data),
        content=data,
        extracted_text=result.text or None,
        extraction_status=result.status,
        extraction_error=result.error,
        word_count=result.word_count,
        quality_flag=result.quality_flag,
        uploaded_at=datetime.now(timezone.utc),
    )
    db.add(attachment)
    await db.flush()
    return _document_response(attachment)


@router.delete("/{id}/document", status_code=status.HTTP_204_NO_CONTENT)
async def delete_assignment_document(
    assignment: Assignment = Depends(get_accessible_assignment),
    student: Student = Depends(get_current_student),
    db: AsyncSession = Depends(get_db),
):
    submission = await _load_submission(assignment.id, student.id, db)
    if submission is None or submission.attachment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=Messages.NO_ASSIGNMENT_DOCUMENT,
        )
    if submission.status != SubmissionStatus.in_progress:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=Messages.ASSIGNMENT_ALREADY_TURNED_IN,
        )

    await db.delete(submission.attachment)
    await db.flush()


@router.post("/{id}/turn-in", response_model=AssignmentSubmissionResponse)
async def turn_in_assignment(
    background_tasks: BackgroundTasks,
    assignment: Assignment = Depends(get_accessible_assignment),
    student: Student = Depends(get_current_student),
    db: AsyncSession = Depends(get_db),
):
    if assignment.status == AssignmentStatus.closed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=Messages.ASSIGNMENT_CLOSED_FOR_SUBMISSIONS,
        )
    if _submission_window_closed(assignment):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=Messages.ASSIGNMENT_CLOSED_FOR_SUBMISSIONS,
        )

    submission = await _load_submission(assignment.id, student.id, db)
    if submission is None or submission.attachment is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=Messages.ASSIGNMENT_NEEDS_DOCUMENT,
        )
    if submission.status != SubmissionStatus.in_progress:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=Messages.ASSIGNMENT_ALREADY_TURNED_IN,
        )

    now = datetime.now(timezone.utc)

    submission.status = SubmissionStatus.submitted
    submission.submitted_at = now
    submission.is_late = now > _as_utc(assignment.due_at)
    db.add(submission)
    await db.flush()

    background_tasks.add_task(ai_service.evaluate_assignment_submission, submission.id)

    return _submission_response(submission)


@router.get("/{id}/my-submission", response_model=AssignmentSubmissionResponse)
async def get_my_submission(
    background_tasks: BackgroundTasks,
    assignment: Assignment = Depends(get_accessible_assignment),
    student: Student = Depends(get_current_student),
    db: AsyncSession = Depends(get_db),
):
    submission = await _load_submission(assignment.id, student.id, db)
    if submission is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=Messages.NO_RESULT_YET
        )

    if submission.status == SubmissionStatus.submitted:
        evaluation = await db.scalar(
            select(Evaluation).where(Evaluation.assignment_submission_id == submission.id)
        )
        submitted_at = submission.submitted_at
        if evaluation is None:
            now = datetime.now(timezone.utc)
            if submitted_at is not None and submitted_at.tzinfo is None:
                submitted_at = submitted_at.replace(tzinfo=timezone.utc)
            if submitted_at is None or now - submitted_at > timedelta(seconds=60):
                submission.submitted_at = now
                db.add(submission)
                await db.flush()
                background_tasks.add_task(
                    ai_service.evaluate_assignment_submission,
                    submission.id,
                )

    return _submission_response(submission)


@router.get("/{id}/submissions", response_model=List[AssignmentRosterRow])
async def assignment_roster(
    assignment: Assignment = Depends(get_owned_assignment),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Student, User, AssignmentSubmission, AnswerAttachment, Evaluation)
        .join(User, Student.user_id == User.id)
        .outerjoin(
            AssignmentSubmission,
            (AssignmentSubmission.student_id == Student.id)
            & (AssignmentSubmission.assignment_id == assignment.id),
        )
        .outerjoin(
            AnswerAttachment,
            AnswerAttachment.assignment_submission_id == AssignmentSubmission.id,
        )
        .outerjoin(
            Evaluation,
            Evaluation.assignment_submission_id == AssignmentSubmission.id,
        )
        .where(Student.section_id == assignment.section_id)
        .order_by(Student.roll_number)
    )

    rows = []
    for student, user, submission, attachment, evaluation in result.all():
        if submission is None:
            state = "not_started"
        elif submission.status == SubmissionStatus.in_progress:
            state = "draft" if attachment is not None else "not_started"
        else:
            state = submission.status.value

        rows.append(
            AssignmentRosterRow(
                student_id=student.id,
                roll_number=student.roll_number,
                full_name=user.full_name,
                state=state,
                is_late=bool(submission.is_late) if submission else False,
                raw_score=submission.raw_score if submission else None,
                total_score=submission.total_score if submission else None,
                word_count=attachment.word_count if attachment else None,
                needs_review=bool(evaluation.needs_review) if evaluation else False,
                submission_id=submission.id if submission else None,
            )
        )
    return rows


@router.get("/submissions/{sid}", response_model=AssignmentSubmissionResponse)
async def get_assignment_submission(
    submission: AssignmentSubmission = Depends(get_accessible_assignment_submission),
    db: AsyncSession = Depends(get_db),
):
    loaded = await db.scalar(
        select(AssignmentSubmission)
        .where(AssignmentSubmission.id == submission.id)
        .options(selectinload(AssignmentSubmission.attachment))
        .execution_options(populate_existing=True)
    )
    return _submission_response(loaded)


@router.get("/submissions/{sid}/evaluation", response_model=AssignmentEvaluationResponse)
async def get_assignment_submission_evaluation(
    background_tasks: BackgroundTasks,
    submission: AssignmentSubmission = Depends(get_accessible_assignment_submission),
    db: AsyncSession = Depends(get_db),
):
    evaluation = await db.scalar(
        select(Evaluation)
        .where(Evaluation.assignment_submission_id == submission.id)
        .options(selectinload(Evaluation.criterion_scores))
        .order_by(Evaluation.evaluated_at.desc())
    )
    if evaluation is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=Messages.NO_RESULT_YET)

    if not evaluation.is_overridden:
        scores = await db.execute(
            select(CriterionScore.feedback).where(CriterionScore.evaluation_id == evaluation.id)
        )
        feedbacks = [feedback or "" for feedback in scores.scalars().all()]
        lacks_line_feedback = bool(feedbacks) and not any(
            "Line " in feedback or "Section" in feedback
            for feedback in feedbacks
        )
        if lacks_line_feedback:
            stale_scores = await db.execute(
                select(CriterionScore).where(CriterionScore.evaluation_id == evaluation.id)
            )
            for score in stale_scores.scalars().all():
                await db.delete(score)
            await db.delete(evaluation)
            submission.status = SubmissionStatus.submitted
            submission.raw_score = None
            submission.total_score = None
            submission.submitted_at = datetime.now(timezone.utc)
            db.add(submission)
            await db.flush()
            background_tasks.add_task(
                ai_service.evaluate_assignment_submission,
                submission.id,
            )

    return evaluation


@router.get("/submissions/{sid}/document")
async def download_assignment_document(
    submission: AssignmentSubmission = Depends(get_accessible_assignment_submission),
    db: AsyncSession = Depends(get_db),
):
    attachment = await db.scalar(
        select(AnswerAttachment).where(
            AnswerAttachment.assignment_submission_id == submission.id
        )
    )
    if attachment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=Messages.NO_ASSIGNMENT_DOCUMENT,
        )

    content = await db.scalar(
        select(AnswerAttachment.content).where(AnswerAttachment.id == attachment.id)
    )
    return StreamingResponse(
        io.BytesIO(content),
        media_type=attachment.content_type,
        headers={"Content-Disposition": content_disposition(attachment.filename)},
    )


async def _assert_owns_submission(
    submission: AssignmentSubmission, current_user: User, db: AsyncSession
) -> Assignment:
    assignment = await db.scalar(
        select(Assignment).where(Assignment.id == submission.assignment_id)
    )
    if not assignment or (
        current_user.role != UserRole.admin
        and assignment.teacher_id != current_user.id
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail=Messages.NO_ACCESS_ASSIGNMENT
        )
    return assignment


@router.post("/submissions/{sid}/override", response_model=AssignmentSubmissionResponse)
async def override_assignment_score(
    req: OverrideRequest,
    sid: uuid.UUID,
    current_user: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
):
    submission = await db.scalar(
        select(AssignmentSubmission)
        .where(AssignmentSubmission.id == sid)
        .options(selectinload(AssignmentSubmission.attachment))
    )
    if not submission:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=Messages.SUBMISSION_NOT_FOUND
        )
    await _assert_owns_submission(submission, current_user, db)

    evaluation = await db.scalar(
        select(Evaluation).where(Evaluation.assignment_submission_id == sid)
    )
    if not evaluation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=Messages.NO_RESULT_YET
        )

    evaluation.total_score = req.total_score
    evaluation.is_overridden = True
    evaluation.override_by = current_user.id
    evaluation.override_reason = req.override_reason

    submission.total_score = req.total_score
    submission.status = SubmissionStatus.evaluated

    db.add(evaluation)
    db.add(submission)
    await db.flush()
    return _submission_response(submission)


@router.post("/submissions/{sid}/regrade", response_model=AssignmentSubmissionResponse)
async def regrade_assignment_submission(
    sid: uuid.UUID,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
):
    submission = await db.scalar(
        select(AssignmentSubmission)
        .where(AssignmentSubmission.id == sid)
        .options(selectinload(AssignmentSubmission.attachment))
    )
    if not submission:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=Messages.SUBMISSION_NOT_FOUND
        )
    await _assert_owns_submission(submission, current_user, db)

    if submission.status == SubmissionStatus.in_progress:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=Messages.NOT_SUBMITTED_YET
        )

    stale = await db.execute(
        select(Evaluation).where(Evaluation.assignment_submission_id == sid)
    )
    for row in stale.scalars().all():
        await db.delete(row)
    await db.flush()

    submission.status = SubmissionStatus.submitted
    submission.raw_score = None
    submission.total_score = None
    db.add(submission)
    await db.flush()

    background_tasks.add_task(ai_service.evaluate_assignment_submission, submission.id)
    return _submission_response(submission)


@router.post("/{id}/regrade-all", response_model=AssignmentRegradeAllResponse)
async def regrade_all(
    background_tasks: BackgroundTasks,
    assignment: Assignment = Depends(get_owned_assignment),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(AssignmentSubmission).where(
            AssignmentSubmission.assignment_id == assignment.id,
            AssignmentSubmission.status.in_(
                (SubmissionStatus.submitted, SubmissionStatus.grading_failed)
            ),
        )
    )
    submissions = list(result.scalars().all())

    for submission in submissions:
        stale = await db.execute(
            select(Evaluation).where(
                Evaluation.assignment_submission_id == submission.id
            )
        )
        for row in stale.scalars().all():
            await db.delete(row)
        submission.status = SubmissionStatus.submitted
        submission.raw_score = None
        submission.total_score = None
        db.add(submission)
    await db.flush()

    for submission in submissions:
        background_tasks.add_task(
            ai_service.evaluate_assignment_submission, submission.id
        )

    return AssignmentRegradeAllResponse(scheduled=len(submissions))


BRIEF_REJECTED_STATUSES = (
    ExtractionStatus.unsupported,
    ExtractionStatus.too_large,
    ExtractionStatus.encrypted,
    ExtractionStatus.failed,
)


@router.post(
    "/{id}/brief",
    response_model=AssignmentFileResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_assignment_brief(
    file: UploadFile = File(...),
    assignment: Assignment = Depends(get_owned_assignment),
    db: AsyncSession = Depends(get_db),
):
    data = await read_within_limit(file, settings.MAX_UPLOAD_BYTES)
    if data is None:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=upload_too_large(settings.MAX_UPLOAD_BYTES),
        )

    result = await extract_text(file.filename or "upload", data)

    if result.status in BRIEF_REJECTED_STATUSES:
        detail = result.error or upload_message(result.status.value)
        if result.status == ExtractionStatus.failed:
            detail = Messages.ASSIGNMENT_FILE_UNREADABLE
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=detail)

    existing = await db.scalar(
        select(AnswerAttachment).where(AnswerAttachment.assignment_id == assignment.id)
    )
    if existing is not None:
        await db.delete(existing)
        await db.flush()

    brief = AnswerAttachment(
        assignment_id=assignment.id,
        filename=file.filename or "assignment",
        content_type=result.detected_type or "application/octet-stream",
        size_bytes=len(data),
        content=data,
        extracted_text=result.text or None,
        extraction_status=result.status,
        extraction_error=result.error,
        word_count=result.word_count,
        quality_flag=result.quality_flag,
        uploaded_at=datetime.now(timezone.utc),
    )
    db.add(brief)
    await db.flush()
    return AssignmentFileResponse.model_validate(brief)


@router.delete("/{id}/brief", status_code=status.HTTP_204_NO_CONTENT)
async def delete_assignment_brief(
    assignment: Assignment = Depends(get_owned_assignment),
    db: AsyncSession = Depends(get_db),
):
    brief = await db.scalar(
        select(AnswerAttachment).where(AnswerAttachment.assignment_id == assignment.id)
    )
    if brief is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=Messages.NO_ASSIGNMENT_FILE
        )
    await db.delete(brief)
    await db.flush()


@router.get("/{id}/brief")
async def download_assignment_brief(
    assignment: Assignment = Depends(get_accessible_assignment),
    db: AsyncSession = Depends(get_db),
):
    brief = await db.scalar(
        select(AnswerAttachment).where(AnswerAttachment.assignment_id == assignment.id)
    )
    if brief is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=Messages.NO_ASSIGNMENT_FILE
        )

    content = await db.scalar(
        select(AnswerAttachment.content).where(AnswerAttachment.id == brief.id)
    )
    return StreamingResponse(
        io.BytesIO(content),
        media_type=brief.content_type,
        headers={"Content-Disposition": content_disposition(brief.filename)},
    )
