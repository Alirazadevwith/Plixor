import csv
import io
import secrets
import uuid
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from core.database import get_db
from core.messages import Messages
from core.dependencies import get_current_user, get_owned_section, require_teacher
from core.security import hash_password
from models.models import Section, Student, User
from models.enums import UserRole
from schemas.schemas import (
    SectionCreate,
    SectionResponse,
    StudentCreate,
    StudentResponse,
    UserResponse,
)

router = APIRouter()


@router.get("", response_model=List[SectionResponse])
async def get_sections(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    if current_user.role == UserRole.admin:
        query = select(Section)
    elif current_user.role == UserRole.teacher:
        query = select(Section).where(Section.teacher_id == current_user.id)
    else:
        query = select(Section).join(Student).where(Student.user_id == current_user.id)

    result = await db.execute(query)
    return list(result.scalars().all())


@router.post("", response_model=SectionResponse, status_code=status.HTTP_201_CREATED)
async def create_section(
    section_in: SectionCreate,
    current_user: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
):
    section = Section(
        name=section_in.name,
        department=section_in.department,
        semester=section_in.semester,
        teacher_id=current_user.id,
    )
    db.add(section)
    await db.flush()
    return section


@router.get("/{id}", response_model=SectionResponse)
async def get_section(
    id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Section).where(Section.id == id))
    section = result.scalar_one_or_none()
    if not section:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=Messages.SECTION_NOT_FOUND)

    if current_user.role == UserRole.teacher and section.teacher_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=Messages.NO_ACCESS)
    elif current_user.role == UserRole.student:
        student_result = await db.execute(
            select(Student).where(Student.user_id == current_user.id, Student.section_id == section.id)
        )
        if not student_result.scalar_one_or_none():
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=Messages.NO_ACCESS)

    return section


@router.put("/{id}", response_model=SectionResponse)
async def update_section(
    section_in: SectionCreate,
    section: Section = Depends(get_owned_section),
    db: AsyncSession = Depends(get_db),
):
    section.name = section_in.name
    section.department = section_in.department
    section.semester = section_in.semester
    db.add(section)
    await db.flush()
    return section


@router.delete("/{id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_section(
    section: Section = Depends(get_owned_section),
    db: AsyncSession = Depends(get_db),
):
    await db.delete(section)
    await db.flush()


@router.get("/{id}/students", response_model=List[StudentResponse])
async def get_section_students(
    section: Section = Depends(get_owned_section),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Student)
        .where(Student.section_id == section.id)
        .options(selectinload(Student.user))
    )
    students = result.scalars().all()

    response = []
    for student in students:
        user_res = UserResponse.model_validate(student.user)
        student_res = StudentResponse.model_validate(student)
        student_res.user = user_res
        response.append(student_res)

    return response


async def _enroll_student(
    db: AsyncSession,
    section: Section,
    *,
    email: str,
    password: str,
    full_name: str,
    roll_number: str,
    department: str,
    semester: str,
):
    user = await db.scalar(select(User).where(User.email == email))
    linked = False
    if user is None:
        user = User(
            email=email,
            password_hash=hash_password(password),
            role=UserRole.student,
            full_name=full_name,
        )
        db.add(user)
        await db.flush()
    else:
        enrolled = await db.scalar(select(Student.id).where(Student.user_id == user.id))
        if enrolled is not None or user.role != UserRole.student:
            return None, None
        if user.email_verified:
            linked = True
        else:
            user.password_hash = hash_password(password)
            user.full_name = full_name
            user.email_verified = True

    student = Student(
        user_id=user.id,
        roll_number=roll_number,
        section_id=section.id,
        department=department,
        semester=semester,
        temporary_password=None if linked else password,
        linked_account=linked,
    )
    db.add(student)
    await db.flush()
    return student, user


@router.post("/{id}/students", response_model=StudentResponse, status_code=status.HTTP_201_CREATED)
async def add_student_to_section(
    student_in: StudentCreate,
    section: Section = Depends(get_owned_section),
    db: AsyncSession = Depends(get_db),
):
    student, user = await _enroll_student(
        db,
        section,
        email=student_in.email,
        password=student_in.password,
        full_name=student_in.full_name,
        roll_number=student_in.roll_number,
        department=student_in.department,
        semester=student_in.semester,
    )
    if student is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=Messages.EMAIL_TAKEN,
        )

    res = StudentResponse.model_validate(student)
    res.user = UserResponse.model_validate(user)
    return res


@router.post("/{id}/import-csv", status_code=status.HTTP_201_CREATED)
async def import_students_csv(
    file: UploadFile = File(...),
    section: Section = Depends(get_owned_section),
    db: AsyncSession = Depends(get_db),
):
    contents = await file.read()
    try:
        decoded = contents.decode("utf-8-sig")
    except UnicodeDecodeError:
        decoded = contents.decode("cp1252")

    dialect = None
    if decoded.strip():
        try:
            dialect = csv.Sniffer().sniff(decoded[:4096], delimiters=",;\t")
        except csv.Error:
            dialect = None
    reader = csv.DictReader(io.StringIO(decoded), dialect=dialect) if dialect else csv.DictReader(io.StringIO(decoded))

    header_aliases = {
        "email": "email", "email address": "email", "email_address": "email",
        "password": "password", "pass": "password",
        "full_name": "full_name", "fullname": "full_name", "full name": "full_name", "name": "full_name",
        "roll_number": "roll_number", "roll no": "roll_number", "roll_no": "roll_number", "roll": "roll_number",
        "department": "department", "dept": "department",
        "semester": "semester", "sem": "semester",
    }

    normalized_reader = []
    for row in reader:
        normalized = {}
        for raw_key, value in row.items():
            key = (raw_key or "").lstrip("\ufeff").strip().lower().replace("-", "_").replace(" ", "_")
            key = key.replace("__", "_")
            normalized[header_aliases.get(key, key)] = (value or "").strip()
        normalized_reader.append(normalized)

    imported_count = 0
    errors = []

    for index, row in enumerate(normalized_reader, start=2):
        email = row.get("email")
        password = row.get("password")
        full_name = row.get("full_name")
        roll_number = row.get("roll_number")
        department = row.get("department")
        semester = row.get("semester")

        missing = [name for name, value in {
            "email": email,
            "password": password,
            "full_name": full_name,
            "roll_number": roll_number,
            "department": department,
            "semester": semester,
        }.items() if not value]
        if missing:
            errors.append(f"Row {index}: missing {', '.join(missing)}")
            continue

        if len(password) < 6:
            errors.append(f"Row {index}: password must be at least 6 characters")
            continue

        if "@" not in email or "." not in email:
            errors.append(f"Row {index}: invalid email")
            continue

        student, _ = await _enroll_student(
            db,
            section,
            email=email,
            password=password,
            full_name=full_name,
            roll_number=roll_number,
            department=department,
            semester=semester,
        )
        if student is None:
            errors.append(f"Email {email} is already registered")
            continue
        imported_count += 1

    await db.commit()
    return {"imported": imported_count, "errors": errors}


@router.post("/{id}/students/{sid}/reset-password")
async def reset_student_temporary_password(
    sid: uuid.UUID,
    section: Section = Depends(get_owned_section),
    db: AsyncSession = Depends(get_db),
):
    student_result = await db.execute(
        select(Student).where(
            Student.id == sid,
            Student.section_id == section.id,
        ).options(selectinload(Student.user))
    )
    student = student_result.scalar_one_or_none()
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=Messages.STUDENT_NOT_IN_SECTION)

    if student.linked_account:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=Messages.OWN_PASSWORD)

    temporary_password = f"Temp{secrets.token_urlsafe(8)}"
    student.user.password_hash = hash_password(temporary_password)
    student.temporary_password = temporary_password

    await db.commit()
    await db.refresh(student)
    return {"temporary_password": temporary_password}


@router.delete("/{id}/students/{sid}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_student_from_section(
    sid: uuid.UUID,
    section: Section = Depends(get_owned_section),
    db: AsyncSession = Depends(get_db),
):
    student_result = await db.execute(select(Student).where(Student.id == sid, Student.section_id == section.id))
    student = student_result.scalar_one_or_none()
    if not student:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=Messages.STUDENT_NOT_IN_SECTION,
        )

    user_result = await db.execute(select(User).where(User.id == student.user_id))
    user = user_result.scalar_one_or_none()

    await db.delete(student)
    if user and not student.linked_account:
        await db.delete(user)

    await db.flush()
