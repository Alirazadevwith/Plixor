import uuid

from sqlalchemy import select

from core.security import verify_password
from models.enums import UserRole
from models.models import Student, Submission, User

from tests.conftest import auth_headers


async def test_student_can_read_own_roll_number(client, make_student):
    student = await make_student(roll_number="DS-2025-016")

    response = await client.get(
        "/api/sections/student/me",
        headers=auth_headers(student.user),
    )

    assert response.status_code == 200
    assert response.json() == {"roll_number": "DS-2025-016"}


async def test_existing_student_can_be_added_to_another_section(
    client, db, make_section, make_student
):
    existing = await make_student(full_name="Existing Student", password="oldpass123")
    section = await make_section()
    teacher = await db.get(User, section.teacher_id)
    original_password_hash = existing.user.password_hash

    response = await client.post(
        f"/api/sections/{section.id}/students",
        headers=auth_headers(teacher),
        json={
            "email": existing.user.email,
            "full_name": "Changed Name",
            "roll_number": "NEW-01",
            "department": section.department,
            "semester": section.semester,
        },
    )

    assert response.status_code == 201
    enrollment = response.json()
    assert enrollment["user_id"] == str(existing.user_id)
    assert enrollment["section_id"] == str(section.id)
    assert enrollment["temporary_password"] is None
    assert existing.user.full_name == "Existing Student"
    assert existing.user.password_hash == original_password_hash
    login_response = await client.post(
        "/api/auth/login",
        json={"email": existing.user.email, "password": "oldpass123"},
    )
    assert login_response.status_code == 200

    enrollments = await db.scalars(
        select(Student).where(Student.user_id == existing.user_id)
    )
    assert len(list(enrollments)) == 2


async def test_csv_import_enrolls_existing_students_and_creates_new_accounts(
    client, db, make_section, make_student
):
    existing = await make_student(full_name="Existing Student", password="oldpass123")
    section = await make_section()
    teacher = await db.get(User, section.teacher_id)
    csv_content = (
        "Full Name,Email,Password,Roll No,Department,Semester\n"
        f"Existing Student,{existing.user.email},,NEW-01,CS,Fall 2026\n"
        "New Student,new.student@example.com,newpass123,NEW-02,CS,Fall 2026\n"
    )

    response = await client.post(
        f"/api/sections/{section.id}/import-csv",
        headers=auth_headers(teacher),
        files={"file": ("students.csv", csv_content.encode(), "text/csv")},
    )

    assert response.status_code == 201
    assert response.json() == {"imported": 2, "errors": []}

    enrollments = await db.scalars(
        select(Student).where(Student.section_id == section.id)
    )
    assert len(list(enrollments)) == 2
    new_user = await db.scalar(
        select(User).where(User.email == "new.student@example.com")
    )
    assert new_user is not None
    assert new_user.role == UserRole.student
    assert verify_password("newpass123", new_user.password_hash)
    assert existing.user.password_hash != new_user.password_hash

    login_response = await client.post(
        "/api/auth/login",
        json={"email": new_user.email, "password": "newpass123"},
    )
    assert login_response.status_code == 200


async def test_second_enrollment_unlocks_that_sections_exams_and_assignments(
    client, db, make_section, make_student, make_exam, make_assignment
):
    existing = await make_student()
    section = await make_section()
    teacher = await db.get(User, section.teacher_id)
    enroll_response = await client.post(
        f"/api/sections/{section.id}/students",
        headers=auth_headers(teacher),
        json={
            "email": existing.user.email,
            "full_name": "Ignored Name",
            "roll_number": "NEW-03",
            "department": section.department,
            "semester": section.semester,
        },
    )
    assert enroll_response.status_code == 201
    enrollment_id = enroll_response.json()["id"]

    exam = await make_exam(section=section)
    assignment = await make_assignment(section=section)
    headers = auth_headers(existing.user)

    exams = await client.get("/api/exams", headers=headers)
    assert exam.id.hex in {row["id"].replace("-", "") for row in exams.json()}
    available_exams = await client.get("/api/exams/student/available", headers=headers)
    assert exam.id.hex in {
        row["id"].replace("-", "") for row in available_exams.json()
    }

    started = await client.post(
        f"/api/submissions/start/{exam.id}", headers=headers
    )
    assert started.status_code == 200
    submission = await db.get(Submission, uuid.UUID(started.json()["submission_id"]))
    assert submission.student_id.hex == enrollment_id.replace("-", "")

    available_assignments = await client.get(
        "/api/assignments/student/available", headers=headers
    )
    assert assignment.id.hex in {
        row["id"].replace("-", "") for row in available_assignments.json()
    }


async def test_removing_one_enrollment_keeps_the_account_and_other_section(
    client, db, make_section, make_student
):
    existing = await make_student()
    section = await make_section()
    teacher = await db.get(User, section.teacher_id)
    enroll_response = await client.post(
        f"/api/sections/{section.id}/students",
        headers=auth_headers(teacher),
        json={
            "email": existing.user.email,
            "full_name": "Ignored Name",
            "roll_number": "NEW-04",
            "department": section.department,
            "semester": section.semester,
        },
    )
    enrollment_id = enroll_response.json()["id"]

    remove_response = await client.delete(
        f"/api/sections/{section.id}/students/{enrollment_id}",
        headers=auth_headers(teacher),
    )

    assert remove_response.status_code == 204
    assert await db.get(User, existing.user_id) is not None
    remaining = await db.scalars(
        select(Student).where(Student.user_id == existing.user_id)
    )
    assert [row.id for row in remaining] == [existing.id]
