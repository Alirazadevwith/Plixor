import pytest
from sqlalchemy import select

from models.models import Student, User, UserRole
from tests.conftest import auth_headers

DETAILS = {
    "password": "teacher-set-1",
    "full_name": "Typed By Teacher",
    "roll_number": "R1",
    "department": "CS",
    "semester": "5",
}


@pytest.fixture
def setup(make_section, make_teacher, make_user):
    async def _setup(**user_fields):
        teacher = await make_teacher()
        section = await make_section(teacher=teacher)
        user = await make_user(role=UserRole.student, full_name="Sam Own")
        for name, value in user_fields.items():
            setattr(user, name, value)
        return teacher, section, user

    return _setup


@pytest.mark.asyncio
async def test_existing_account_is_linked_and_stays_the_students(client, db, setup):
    teacher, section, user = await setup()
    original_hash = user.password_hash
    headers = auth_headers(teacher)
    base = f"/api/sections/{section.id}/students"

    added = await client.post(base, headers=headers, json={"email": user.email, **DETAILS})

    assert added.status_code == 201
    assert added.json()["linked_account"] is True
    assert added.json()["temporary_password"] is None
    assert (user.full_name, user.password_hash) == ("Sam Own", original_hash)

    student_id = added.json()["id"]
    reset = await client.post(f"{base}/{student_id}/reset-password", headers=headers)
    assert reset.status_code == 403

    removed = await client.delete(f"{base}/{student_id}", headers=headers)
    assert removed.status_code == 204
    assert await db.scalar(select(User.id).where(User.id == user.id)) == user.id
    assert await db.scalar(select(Student.id).where(Student.user_id == user.id)) is None


@pytest.mark.asyncio
async def test_unverified_account_takes_the_teachers_password(client, setup):
    teacher, section, user = await setup(email_verified=False)
    original_hash = user.password_hash

    added = await client.post(
        f"/api/sections/{section.id}/students",
        headers=auth_headers(teacher),
        json={"email": user.email, **DETAILS},
    )

    assert added.json()["linked_account"] is False
    assert user.email_verified is True
    assert user.password_hash != original_hash


@pytest.mark.asyncio
async def test_teacher_email_cannot_be_enrolled(client, setup):
    teacher, section, _ = await setup()

    added = await client.post(
        f"/api/sections/{section.id}/students",
        headers=auth_headers(teacher),
        json={"email": teacher.email, **DETAILS},
    )

    assert added.status_code == 400


@pytest.mark.asyncio
async def test_flashcards_work_without_a_section(client, make_user):
    user = await make_user(role=UserRole.student)

    response = await client.get("/api/flashcards/decks", headers=auth_headers(user))

    assert response.status_code == 200
    assert response.json() == []
