import math
import random
import uuid
from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload
from core.database import get_db
from core.messages import Messages, exam_marks_mismatch
from core.dependencies import (
    get_current_student,
    get_accessible_exam,
    get_current_user,
    get_owned_exam,
    require_student,
    require_teacher,
)
from models.models import Assignment, Exam, Question, MCQOption, RubricCriterion, Student, Submission, User
from models.enums import UserRole, ExamType, ExamStatus, QuestionType, SubmissionStatus
from schemas.schemas import (
    ExamCreate,
    ExamResponse,
    QuestionCreate,
    QuestionEdit,
    QuestionResponse,
    RubricCriterionResponse,
)
from schemas.ai_schemas import QuestionGenerationConfig
from services.ai_service import ai_service

router = APIRouter()


async def validate_exam_is_publishable(exam: Exam, db: AsyncSession) -> None:
    """Refuse to activate an exam whose answer key cannot grade correctly.

    Grading was simplified to a single exact-match comparison for MCQs, which
    removed the fallback that used to paper over a mismarked key. Both problems
    below are silent and terminal once students sit the exam:

      - an MCQ with no correct option flagged fails the entire class on that
        question, with explanation "Incorrect option." and nothing saying why;
      - an MCQ with two flagged accepts only the first, so a student who picks
        the other correct answer scores zero;
      - a subjective question with no rubric criteria assesses nothing, so its
        marks are recorded as 0 for everyone.
    """
    result = await db.execute(
        select(Question).where(Question.exam_id == exam.id).order_by(Question.order_index)
    )
    questions = result.scalars().all()

    if not questions:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=Messages.EXAM_HAS_NO_QUESTIONS,
        )

    problems = []
    for q in questions:
        label = f"Question {q.order_index}"
        if q.question_type == QuestionType.mcq:
            # Counted in SQL: a relationship already loaded on this instance
            # could be stale, and publishing is exactly when it must not be.
            total = await db.scalar(
                select(func.count(MCQOption.id)).where(MCQOption.question_id == q.id)
            )
            correct = await db.scalar(
                select(func.count(MCQOption.id)).where(
                    MCQOption.question_id == q.id, MCQOption.is_correct.is_(True)
                )
            )
            if (total or 0) < 2:
                problems.append(f"{label} needs at least two options.")
            if not correct:
                problems.append(f"{label} has no option marked correct.")
            elif correct > 1:
                problems.append(
                    f"{label} has {correct} options marked correct; exactly one is required."
                )
        else:
            rubrics = await db.scalar(
                select(func.count(RubricCriterion.id)).where(
                    RubricCriterion.question_id == q.id
                )
            )
            if not rubrics:
                problems.append(
                    f"{label} is a written question with no rubric criteria, so it "
                    f"cannot be graded. Add criteria or generate a rubric."
                )

    question_total = sum(q.marks for q in questions)
    if not math.isclose(question_total, exam.total_marks, abs_tol=0.01):
        problems.append(exam_marks_mismatch(question_total, exam.total_marks))

    if problems:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=" ".join(problems),
        )


@router.get("", response_model=List[ExamResponse])
async def get_exams(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    if current_user.role == UserRole.admin:
        query = select(Exam).where(Exam.exam_type.notin_([ExamType.cp, ExamType.assignment]))
    elif current_user.role == UserRole.teacher:
        query = select(Exam).where(
            Exam.teacher_id == current_user.id,
            Exam.exam_type.notin_([ExamType.cp, ExamType.assignment]),
        )
    else:
        query = select(Exam).where(
            Exam.section_id.in_(
                select(Student.section_id).where(Student.user_id == current_user.id)
            ),
            Exam.status != ExamStatus.draft,
            Exam.archived_at.is_(None),
            Exam.exam_type.notin_([ExamType.cp, ExamType.assignment]),
        )

    result = await db.execute(query)
    return list(result.scalars().all())


@router.post("", response_model=ExamResponse, status_code=status.HTTP_201_CREATED)
async def create_exam(
    exam_in: ExamCreate,
    current_user: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
):
    exam = Exam(
        title=exam_in.title,
        subject=exam_in.subject,
        exam_type=exam_in.exam_type,
        section_id=exam_in.section_id,
        teacher_id=current_user.id,
        duration_minutes=exam_in.duration_minutes,
        total_marks=exam_in.total_marks,
        start_time=exam_in.start_time,
        end_time=exam_in.end_time,
        status=ExamStatus.draft,
        is_randomized=exam_in.is_randomized,
    )
    db.add(exam)
    await db.flush()
    await db.commit()
    await db.refresh(exam)
    return exam


@router.get("/student/available", response_model=List[ExamResponse])
async def get_available_exams(
    current_user: User = Depends(require_student),
    db: AsyncSession = Depends(get_db),
    _: Student = Depends(get_current_student),
):
    now = datetime.now(timezone.utc)
    result = await db.execute(
        select(Exam)
        .join(
            Student,
            (Student.section_id == Exam.section_id)
            & (Student.user_id == current_user.id),
        )
        .outerjoin(
            Submission,
            (Submission.exam_id == Exam.id) & (Submission.student_id == Student.id),
        )
        .where(
            Exam.status == ExamStatus.active,
            Exam.archived_at.is_(None),
            Exam.exam_type.notin_([ExamType.cp, ExamType.assignment]),
            Exam.end_time >= now,
            Submission.id.is_(None),
        )
        .distinct()
    )
    return list(result.scalars().all())


@router.get("/{id}", response_model=ExamResponse)
async def get_exam(exam: Exam = Depends(get_accessible_exam)):
    return exam


@router.put("/{id}", response_model=ExamResponse)
async def update_exam(
    exam_in: ExamCreate,
    exam: Exam = Depends(get_owned_exam),
    db: AsyncSession = Depends(get_db),
):
    exam.title = exam_in.title
    exam.subject = exam_in.subject
    exam.exam_type = exam_in.exam_type
    exam.section_id = exam_in.section_id
    exam.duration_minutes = exam_in.duration_minutes
    exam.total_marks = exam_in.total_marks
    exam.start_time = exam_in.start_time
    exam.end_time = exam_in.end_time
    exam.is_randomized = exam_in.is_randomized
    db.add(exam)
    await db.flush()
    await db.commit()
    await db.refresh(exam)
    return exam


@router.delete("/{id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_exam(
    exam: Exam = Depends(get_owned_exam),
    db: AsyncSession = Depends(get_db),
):
    if exam.archived_at is None:
        exam.archived_at = datetime.now(timezone.utc)
        if exam.status == ExamStatus.active:
            exam.end_time = exam.archived_at
        db.add(exam)
        twin = await db.get(Assignment, exam.id)
        if twin is not None:
            twin.archived_at = exam.archived_at
    await db.flush()
    await db.commit()


@router.get("/{id}/questions", response_model=List[QuestionResponse])
async def get_exam_questions(
    current_user: User = Depends(get_current_user),
    exam: Exam = Depends(get_accessible_exam),
    db: AsyncSession = Depends(get_db),
):
    q_result = await db.execute(
        select(Question)
        .where(Question.exam_id == exam.id)
        .options(selectinload(Question.options), selectinload(Question.rubrics))
        .order_by(Question.order_index)
    )
    questions = q_result.scalars().all()

    hide_answers = current_user.role == UserRole.student
    if hide_answers:
        # Once the student has handed in, the answer key is theirs to see.
        student_result = await db.execute(
            select(Student).where(
                Student.user_id == current_user.id,
                Student.section_id == exam.section_id,
            )
        )
        student = student_result.scalar_one_or_none()
        if student:
            sub_res = await db.execute(
                select(Submission).where(
                    Submission.exam_id == exam.id,
                    Submission.student_id == student.id,
                )
            )
            submission = sub_res.scalar_one_or_none()
            if submission and submission.status in (
                SubmissionStatus.submitted,
                SubmissionStatus.evaluated,
            ):
                hide_answers = False

    response = []
    for q in questions:
        q_data = QuestionResponse.model_validate(q)
        if hide_answers:
            q_data.model_answer = None
            q_data.rubrics = []
            for opt in q_data.options:
                opt.is_correct = False
        response.append(q_data)

    if hide_answers and exam.is_randomized:
        rng = random.Random(str(current_user.id) + str(exam.id))
        rng.shuffle(response)

    return response


@router.post("/{id}/questions", response_model=QuestionResponse, status_code=status.HTTP_201_CREATED)
async def add_question(
    q_in: QuestionCreate,
    exam: Exam = Depends(get_owned_exam),
    db: AsyncSession = Depends(get_db),
):

    question = Question(
        exam_id=exam.id,
        question_type=q_in.question_type,
        question_text=q_in.question_text,
        model_answer=q_in.model_answer,
        marks=q_in.marks,
        difficulty=q_in.difficulty,
        bloom_level=q_in.bloom_level,
        order_index=q_in.order_index,
    )
    db.add(question)
    await db.flush()

    if q_in.question_type == QuestionType.mcq and q_in.options:
        for opt in q_in.options:
            option = MCQOption(
                question_id=question.id,
                option_text=opt.option_text,
                is_correct=opt.is_correct,
                option_order=opt.option_order,
            )
            db.add(option)

    if q_in.question_type == QuestionType.subjective and q_in.rubrics:
        for rub in q_in.rubrics:
            rubric = RubricCriterion(
                question_id=question.id,
                criterion_name=rub.criterion_name,
                description=rub.description,
                keywords=rub.keywords,
                marks=rub.marks,
                weight=rub.weight,
            )
            db.add(rubric)

    await db.flush()
    await db.commit()
    q_res = await db.execute(
        select(Question)
        .where(Question.id == question.id)
        .options(selectinload(Question.options), selectinload(Question.rubrics))
    )
    return q_res.scalar_one()


@router.post("/{id}/questions/generate-ai", response_model=List[QuestionResponse])
async def generate_questions_ai(
    config: QuestionGenerationConfig,
    exam: Exam = Depends(get_owned_exam),
    db: AsyncSession = Depends(get_db),
):

    generated = await ai_service.generate_questions(
        topic=config.topic,
        difficulty=config.difficulty,
        bloom_level=config.bloom_level,
        num_questions=config.num_questions,
        marks=config.marks,
        question_type=config.question_type,
    )

    saved_questions = []
    for g_q in generated:
        question = Question(
            exam_id=exam.id,
            question_type=g_q.question_type,
            question_text=g_q.question_text,
            model_answer=g_q.model_answer,
            marks=g_q.marks,
            difficulty=g_q.difficulty,
            bloom_level=g_q.bloom_level,
            order_index=1,
        )
        db.add(question)
        await db.flush()

        if g_q.question_type == QuestionType.mcq and g_q.options:
            for idx, opt in enumerate(g_q.options):
                option = MCQOption(
                    question_id=question.id,
                    option_text=opt.option_text,
                    is_correct=opt.is_correct,
                    option_order=idx + 1,
                )
                db.add(option)

        saved_questions.append(question)

    await db.flush()
    await db.commit()
    ids = [sq.id for sq in saved_questions]
    if not ids:
        return []
    q_res = await db.execute(
        select(Question)
        .where(Question.id.in_(ids))
        .options(selectinload(Question.options), selectinload(Question.rubrics))
    )
    loaded_questions = {q.id: q for q in q_res.scalars().all()}
    return [loaded_questions[qid] for qid in ids if qid in loaded_questions]


@router.put("/{id}/questions/{qid}", response_model=QuestionResponse)
async def update_question(
    qid: uuid.UUID,
    q_in: QuestionCreate,
    exam: Exam = Depends(get_owned_exam),
    db: AsyncSession = Depends(get_db),
):

    q_result = await db.execute(select(Question).where(Question.id == qid, Question.exam_id == exam.id))
    question = q_result.scalar_one_or_none()
    if not question:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=Messages.QUESTION_NOT_FOUND)

    question.question_type = q_in.question_type
    question.question_text = q_in.question_text
    question.model_answer = q_in.model_answer
    question.marks = q_in.marks
    question.difficulty = q_in.difficulty
    question.bloom_level = q_in.bloom_level
    question.order_index = q_in.order_index

    opt_delete = await db.execute(select(MCQOption).where(MCQOption.question_id == qid))
    for opt in opt_delete.scalars().all():
        await db.delete(opt)

    rub_delete = await db.execute(
        select(RubricCriterion).where(RubricCriterion.question_id == qid)
    )
    for rub in rub_delete.scalars().all():
        await db.delete(rub)

    if q_in.question_type == QuestionType.mcq and q_in.options:
        for opt in q_in.options:
            option = MCQOption(
                question_id=question.id,
                option_text=opt.option_text,
                is_correct=opt.is_correct,
                option_order=opt.option_order,
            )
            db.add(option)

    if q_in.question_type == QuestionType.subjective and q_in.rubrics:
        for rub in q_in.rubrics:
            rubric = RubricCriterion(
                question_id=question.id,
                criterion_name=rub.criterion_name,
                description=rub.description,
                keywords=rub.keywords,
                marks=rub.marks,
                weight=rub.weight,
            )
            db.add(rubric)

    db.add(question)
    await db.flush()
    await db.commit()
    q_res = await db.execute(
        select(Question)
        .where(Question.id == question.id)
        .options(selectinload(Question.options), selectinload(Question.rubrics))
    )
    return q_res.scalar_one()


@router.patch("/{id}/questions/{qid}", response_model=QuestionResponse)
async def edit_question(
    qid: uuid.UUID,
    q_in: QuestionEdit,
    exam: Exam = Depends(get_owned_exam),
    db: AsyncSession = Depends(get_db),
):
    q_result = await db.execute(
        select(Question)
        .where(Question.id == qid, Question.exam_id == exam.id)
        .options(selectinload(Question.options), selectinload(Question.rubrics))
    )
    question = q_result.scalar_one_or_none()
    if not question:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=Messages.QUESTION_NOT_FOUND,
        )

    existing_rubrics = {rubric.id: rubric for rubric in question.rubrics}
    if set(existing_rubrics) != {rubric.id for rubric in q_in.rubrics}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=Messages.RUBRIC_CHANGED,
        )

    question.question_text = q_in.question_text.strip()
    question.model_answer = q_in.model_answer.strip() if q_in.model_answer else None
    question.marks = q_in.marks

    rubric_total = sum(rubric.marks for rubric in q_in.rubrics)
    for rubric_edit in q_in.rubrics:
        rubric = existing_rubrics[rubric_edit.id]
        rubric.criterion_name = rubric_edit.criterion_name.strip()
        rubric.description = rubric_edit.description.strip()
        rubric.keywords = rubric_edit.keywords.strip()
        rubric.marks = rubric_edit.marks
        rubric.weight = rubric_edit.marks / rubric_total

    await db.commit()
    updated_result = await db.execute(
        select(Question)
        .where(Question.id == question.id)
        .options(selectinload(Question.options), selectinload(Question.rubrics))
    )
    return updated_result.scalar_one()


@router.delete("/{id}/questions/{qid}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_question(
    qid: uuid.UUID,
    exam: Exam = Depends(get_owned_exam),
    db: AsyncSession = Depends(get_db),
):

    q_result = await db.execute(select(Question).where(Question.id == qid, Question.exam_id == exam.id))
    question = q_result.scalar_one_or_none()
    if not question:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=Messages.QUESTION_NOT_FOUND)

    await db.delete(question)
    await db.flush()
    await db.commit()


@router.post("/{id}/questions/{qid}/generate-rubric", response_model=List[RubricCriterionResponse])
async def generate_rubric_ai(
    qid: uuid.UUID,
    exam: Exam = Depends(get_owned_exam),
    db: AsyncSession = Depends(get_db),
):

    q_result = await db.execute(select(Question).where(Question.id == qid, Question.exam_id == exam.id))
    question = q_result.scalar_one_or_none()
    if not question:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=Messages.QUESTION_NOT_FOUND)

    if question.question_type != QuestionType.subjective or not question.model_answer:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=Messages.RUBRIC_NEEDS_MODEL_ANSWER,
        )

    rubrics = await ai_service.generate_rubric(
        question_text=question.question_text,
        model_answer=question.model_answer,
        marks=question.marks,
    )

    rub_delete = await db.execute(
        select(RubricCriterion).where(RubricCriterion.question_id == qid)
    )
    for rub in rub_delete.scalars().all():
        await db.delete(rub)

    saved_rubrics = []
    for rub_data in rubrics:
        rubric = RubricCriterion(
            question_id=qid,
            criterion_name=rub_data.criterion_name,
            description=rub_data.description,
            keywords=rub_data.keywords,
            marks=rub_data.marks,
            weight=rub_data.weight,
        )
        db.add(rubric)
        saved_rubrics.append(rubric)

    await db.flush()
    await db.commit()
    return saved_rubrics


@router.post("/{id}/publish", response_model=ExamResponse)
async def publish_exam(
    exam: Exam = Depends(get_owned_exam),
    db: AsyncSession = Depends(get_db),
):
    await validate_exam_is_publishable(exam, db)
    exam.status = ExamStatus.active
    db.add(exam)
    await db.flush()
    await db.commit()
    await db.refresh(exam)
    return exam
