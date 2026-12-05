import uuid
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from core.database import get_db
from core.dependencies import (
    get_accessible_assignment,
    get_current_user,
    get_owned_assignment,
    require_teacher,
)
from core.messages import Messages
from models.enums import AssignmentStatus, SubmissionStatus, UserRole
from models.models import (
    Assignment,
    AssignmentSubmission,
    Evaluation,
    RubricCriterion,
    Section,
    Student,
    User,
)
from schemas.schemas import (
    AssignmentCreate,
    AssignmentCriteriaReplace,
    AssignmentCriteriaTextEdit,
    AssignmentPublishResponse,
    AssignmentResponse,
)
from services.ai_service import ai_service

router = APIRouter()

MARK_TOLERANCE = 0.01


async def _load_with_criteria(assignment_id: uuid.UUID, db: AsyncSession) -> Assignment:
    result = await db.execute(
        select(Assignment)
        .where(Assignment.id == assignment_id)
        .options(selectinload(Assignment.criteria))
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
        status=AssignmentStatus.draft,
    )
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
    assignment.due_at = payload.due_at
    assignment.cutoff_at = payload.cutoff_at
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
    if not assignment.model_answer:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=Messages.RUBRIC_NEEDS_MODEL_ANSWER,
        )
    if await _has_graded_submission(assignment.id, db):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=Messages.ASSIGNMENT_RUBRIC_LOCKED,
        )

    generated = await ai_service.generate_rubric(
        question_text=assignment.instructions,
        model_answer=assignment.model_answer,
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
