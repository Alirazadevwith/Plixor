import uuid

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.database import get_db
from core.messages import Messages
from core.security import decode_access_token
from models.enums import AssignmentStatus, ExamStatus, UserRole
from models.models import (
    Assignment,
    AssignmentSubmission,
    Exam,
    Section,
    Student,
    User,
)

# auto_error=False so an absent or malformed Authorization header reaches our
# own handler. FastAPI's default answers with "Not authenticated", which is
# its wording, not ours, and reads as a system message rather than a sentence.
bearer_scheme = HTTPBearer(auto_error=False)


def pending_approval() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail=Messages.PENDING_APPROVAL,
        headers={"X-Approval-Required": "true"},
    )


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=Messages.SESSION_EXPIRED,
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_access_token(credentials.credentials)
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=Messages.SESSION_EXPIRED,
        )

    try:
        user_uuid = uuid.UUID(user_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=Messages.SESSION_EXPIRED,
        )

    result = await db.execute(select(User).where(User.id == user_uuid))
    user = result.scalar_one_or_none()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=Messages.SESSION_EXPIRED,
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=Messages.ACCOUNT_INACTIVE,
        )

    if not user.is_approved:
        raise pending_approval()

    return user


async def require_teacher(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role not in (UserRole.teacher, UserRole.admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=Messages.TEACHER_ONLY,
        )
    return current_user


async def require_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != UserRole.admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=Messages.ADMIN_ONLY,
        )
    return current_user


async def require_student(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != UserRole.student:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=Messages.STUDENT_ONLY,
        )
    return current_user


async def get_current_student(
    current_user: User = Depends(require_student),
    db: AsyncSession = Depends(get_db),
) -> Student:
    """Return one enrollment row for features that are user-wide.

    Section-scoped routes must resolve the enrollment for their specific section.
    """
    result = await db.execute(
        select(Student)
        .where(Student.user_id == current_user.id)
        .order_by(Student.id)
        .limit(1)
    )
    student = result.scalar_one_or_none()
    if not student:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=Messages.NO_STUDENT_RECORD,
            headers={"X-Student-Record-Missing": "true"},
        )
    return student


def _owns(user: User, owner_id: uuid.UUID) -> bool:
    return user.role == UserRole.admin or owner_id == user.id


async def load_exam(exam_id: uuid.UUID, db: AsyncSession) -> Exam:
    result = await db.execute(select(Exam).where(Exam.id == exam_id))
    exam = result.scalar_one_or_none()
    if not exam:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=Messages.EXAM_NOT_FOUND)
    return exam


async def get_owned_exam(
    id: uuid.UUID,
    current_user: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> Exam:
    """An exam the calling teacher owns (admins own everything)."""
    exam = await load_exam(id, db)
    if not _owns(current_user, exam.teacher_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=Messages.NO_ACCESS_EXAM,
        )
    return exam


async def get_owned_section(
    id: uuid.UUID,
    current_user: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> Section:
    """A section the calling teacher owns (admins own everything)."""
    result = await db.execute(select(Section).where(Section.id == id))
    section = result.scalar_one_or_none()
    if not section:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=Messages.SECTION_NOT_FOUND)
    if not _owns(current_user, section.teacher_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=Messages.NO_ACCESS_SECTION,
        )
    return section


async def get_accessible_exam(
    id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Exam:
    """An exam the caller may read.

    Teachers and admins: ownership. Students: the exam must belong to their
    section and must not still be a draft.
    """
    exam = await load_exam(id, db)

    if current_user.role == UserRole.student:
        student_id = await db.scalar(
            select(Student.id).where(
                Student.user_id == current_user.id,
                Student.section_id == exam.section_id,
            )
        )
        if (
            student_id is None
            or exam.status == ExamStatus.draft
            or exam.archived_at is not None
        ):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=Messages.NO_ACCESS)
        return exam

    if current_user.role == UserRole.teacher and exam.teacher_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=Messages.NO_ACCESS)

    return exam


async def load_assignment(assignment_id: uuid.UUID, db: AsyncSession) -> Assignment:
    result = await db.execute(select(Assignment).where(Assignment.id == assignment_id))
    assignment = result.scalar_one_or_none()
    if not assignment or assignment.archived_at is not None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=Messages.ASSIGNMENT_NOT_FOUND
        )
    return assignment


async def get_owned_assignment(
    id: uuid.UUID,
    current_user: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> Assignment:
    assignment = await load_assignment(id, db)
    if not _owns(current_user, assignment.teacher_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=Messages.NO_ACCESS_ASSIGNMENT,
        )
    return assignment


async def get_accessible_assignment(
    id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Assignment:
    assignment = await load_assignment(id, db)

    if current_user.role == UserRole.student:
        student_id = await db.scalar(
            select(Student.id).where(
                Student.user_id == current_user.id,
                Student.section_id == assignment.section_id,
            )
        )
        if (
            student_id is None
            or assignment.status == AssignmentStatus.draft
        ):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=Messages.NO_ACCESS)
        return assignment

    if current_user.role == UserRole.teacher and assignment.teacher_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=Messages.NO_ACCESS)

    return assignment


async def get_current_student_for_assignment(
    assignment: Assignment = Depends(get_accessible_assignment),
    current_user: User = Depends(require_student),
    db: AsyncSession = Depends(get_db),
) -> Student:
    result = await db.execute(
        select(Student).where(
            Student.user_id == current_user.id,
            Student.section_id == assignment.section_id,
        )
    )
    student = result.scalar_one_or_none()
    if not student:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=Messages.NO_ACCESS,
        )
    return student


async def get_accessible_assignment_submission(
    sid: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AssignmentSubmission:
    result = await db.execute(
        select(AssignmentSubmission).where(AssignmentSubmission.id == sid)
    )
    submission = result.scalar_one_or_none()
    if not submission:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=Messages.SUBMISSION_NOT_FOUND
        )

    await load_assignment(submission.assignment_id, db)

    if current_user.role == UserRole.admin:
        return submission

    if current_user.role == UserRole.student:
        is_own_submission = await db.scalar(
            select(Student.id).where(
                Student.id == submission.student_id,
                Student.user_id == current_user.id,
            )
        )
        if not is_own_submission:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=Messages.NO_ACCESS)
        return submission

    assignment = await load_assignment(submission.assignment_id, db)
    if assignment.teacher_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=Messages.NO_ACCESS)
    return submission
