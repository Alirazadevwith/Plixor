import csv
import io
import secrets
import uuid
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload
from core.database import get_db
from core.messages import Messages
from core.dependencies import (
    get_current_student,
    get_current_user,
    get_owned_section,
    require_teacher,
)
from core.security import hash_password
from models.models import (
    Assignment,
    AssignmentSubmission,
    Exam,
    Section,
    Student,
    Submission,
    User,
)
from models.enums import SubmissionStatus, UserRole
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


@router.get("/student/me")
async def get_my_student_record(
    current_student: Student = Depends(get_current_student),
):
    return {"roll_number": current_student.roll_number}


@router.post("", response_model=SectionResponse, status_code=status.HTTP_201_CREATED)
async def create_section(
    section_in: SectionCreate,
    current_user: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
):
    section = Section(
        name=section_in.name,
        department=section_in.department,
        subject=section_in.subject,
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
    section.subject = section_in.subject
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
        exam_scores = await db.execute(
            select(Submission.total_score, Exam.total_marks)
            .join(Exam, Submission.exam_id == Exam.id)
            .where(
                Submission.student_id == student.id,
                Submission.status == SubmissionStatus.evaluated,
                Submission.total_score.is_not(None),
                Exam.total_marks > 0,
            )
        )
        assignment_scores = await db.execute(
            select(AssignmentSubmission.total_score, Assignment.total_marks)
            .join(Assignment, AssignmentSubmission.assignment_id == Assignment.id)
            .where(
                AssignmentSubmission.student_id == student.id,
                AssignmentSubmission.status == SubmissionStatus.evaluated,
                AssignmentSubmission.total_score.is_not(None),
                Assignment.total_marks > 0,
            )
        )

        percentages = [
            (float(score) / float(total_marks)) * 100
            for score, total_marks in [*exam_scores.all(), *assignment_scores.all()]
        ]
        average = round(sum(percentages) / len(percentages), 1) if percentages else None

        user_res = UserResponse.model_validate(student.user)
        student_res = StudentResponse.model_validate(student)
        student_res.user = user_res
        student_res.average_score = average
        response.append(student_res)

    return response


@router.post("/{id}/students", response_model=StudentResponse, status_code=status.HTTP_201_CREATED)
async def add_student_to_section(
    student_in: StudentCreate,
    section: Section = Depends(get_owned_section),
    db: AsyncSession = Depends(get_db),
):
    student_email = str(student_in.email).strip().lower()
    email_check = await db.execute(select(User).where(func.lower(func.trim(User.email)) == student_email))
    user = email_check.scalar_one_or_none()
    temporary_password = None
    if user and user.role != UserRole.student:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=Messages.EMAIL_TAKEN,
        )

    if user is None:
        if not student_in.password:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=Messages.STUDENT_PASSWORD_REQUIRED,
            )
        temporary_password = student_in.password
        user = User(
            email=student_email,
            password_hash=hash_password(student_in.password),
            role=UserRole.student,
            full_name=student_in.full_name,
        )
        db.add(user)
        await db.flush()
    else:
        existing_student = await db.scalar(
            select(Student.id).where(
                Student.user_id == user.id,
                Student.section_id == section.id,
            )
        )
        if existing_student:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=Messages.STUDENT_ALREADY_IN_SECTION,
            )

    student = Student(
        user_id=user.id,
        roll_number=student_in.roll_number,
        section_id=section.id,
        department=student_in.department,
        semester=student_in.semester,
        temporary_password=temporary_password,
    )
    db.add(student)
    await db.flush()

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
            "full_name": full_name,
            "roll_number": roll_number,
            "department": department,
            "semester": semester,
        }.items() if not value]
        if missing:
            errors.append(f"Row {index}: missing {', '.join(missing)}")
            continue

        if "@" not in email or "." not in email:
            errors.append(f"Row {index}: invalid email")
            continue

        user = await db.scalar(select(User).where(User.email == email))
        is_new_user = user is None
        if user and user.role != UserRole.student:
            errors.append(f"Row {index}: {Messages.EMAIL_TAKEN}")
            continue

        if user:
            existing_student = await db.scalar(
                select(Student.id).where(
                    Student.user_id == user.id,
                    Student.section_id == section.id,
                )
            )
            if existing_student:
                errors.append(f"Row {index}: {Messages.STUDENT_ALREADY_IN_SECTION}")
                continue
        else:
            if not password:
                errors.append(f"Row {index}: missing password")
                continue
            if len(password) < 6:
                errors.append(f"Row {index}: password must be at least 6 characters")
                continue
            user = User(
                email=email,
                password_hash=hash_password(password),
                role=UserRole.student,
                full_name=full_name,
            )
            db.add(user)
            await db.flush()

        student = Student(
            user_id=user.id,
            roll_number=roll_number,
            section_id=section.id,
            department=department,
            semester=semester,
            temporary_password=password if is_new_user else None,
        )
        db.add(student)
        await db.flush()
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

    temporary_password = f"Temp{secrets.token_urlsafe(8)}"
    student.user.password_hash = hash_password(temporary_password)
    siblings_result = await db.execute(
        select(Student).where(Student.user_id == student.user_id)
    )
    for enrollment in siblings_result.scalars().all():
        enrollment.temporary_password = temporary_password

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

    other_enrollment_id = await db.scalar(
        select(Student.id)
        .where(Student.user_id == student.user_id, Student.id != student.id)
        .limit(1)
    )
    await db.delete(student)
    if other_enrollment_id is None:
        user = await db.get(User, student.user_id)
        if user:
            await db.delete(user)

    await db.flush()
