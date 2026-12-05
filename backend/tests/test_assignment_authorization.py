import uuid

import pytest
from fastapi import HTTPException

from core.dependencies import (
    get_accessible_assignment,
    get_accessible_assignment_submission,
    get_owned_assignment,
)
from models.enums import AssignmentStatus, UserRole


async def test_owned_assignment_rejects_another_teacher(db, make_teacher, make_assignment):
    assignment = await make_assignment()
    other = await make_teacher()
    with pytest.raises(HTTPException) as exc:
        await get_owned_assignment(assignment.id, other, db)
    assert exc.value.status_code == 403


async def test_owned_assignment_allows_admin(db, make_user, make_assignment):
    assignment = await make_assignment()
    admin = await make_user(role=UserRole.admin)
    assert (await get_owned_assignment(assignment.id, admin, db)).id == assignment.id


async def test_missing_assignment_is_404(db, make_teacher):
    teacher = await make_teacher()
    with pytest.raises(HTTPException) as exc:
        await get_owned_assignment(uuid.uuid4(), teacher, db)
    assert exc.value.status_code == 404


async def test_accessible_assignment_rejects_draft_for_student(db, make_student, make_assignment):
    assignment = await make_assignment(status=AssignmentStatus.draft)
    student = await make_student(section=assignment.section)
    with pytest.raises(HTTPException) as exc:
        await get_accessible_assignment(assignment.id, student.user, db)
    assert exc.value.status_code == 403


async def test_accessible_assignment_rejects_other_section(db, make_student, make_assignment):
    assignment = await make_assignment()
    student = await make_student()
    with pytest.raises(HTTPException) as exc:
        await get_accessible_assignment(assignment.id, student.user, db)
    assert exc.value.status_code == 403


async def test_accessible_assignment_allows_own_section_student(db, make_student, make_assignment):
    assignment = await make_assignment()
    student = await make_student(section=assignment.section)
    resolved = await get_accessible_assignment(assignment.id, student.user, db)
    assert resolved.id == assignment.id


async def test_submission_dependency_rejects_other_student(
    db, make_assignment_submission, make_student
):
    submission = await make_assignment_submission()
    intruder = await make_student()
    with pytest.raises(HTTPException) as exc:
        await get_accessible_assignment_submission(submission.id, intruder.user, db)
    assert exc.value.status_code == 403


async def test_submission_dependency_allows_owning_student(db, make_assignment_submission):
    submission = await make_assignment_submission()
    resolved = await get_accessible_assignment_submission(
        submission.id, submission.student.user, db
    )
    assert resolved.id == submission.id


async def test_submission_dependency_allows_assignment_teacher(db, make_assignment_submission):
    submission = await make_assignment_submission()
    resolved = await get_accessible_assignment_submission(
        submission.id, submission.assignment.teacher, db
    )
    assert resolved.id == submission.id
