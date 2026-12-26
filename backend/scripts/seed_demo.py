import argparse
import asyncio
import getpass
import os
import random
import sys
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, select

from core.database import AsyncSessionLocal, engine
from core.security import hash_password
from models.enums import (
    AssignmentStatus,
    BloomLevel,
    Difficulty,
    ExamStatus,
    ExamType,
    ExtractionStatus,
    QuestionType,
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
    Flashcard,
    FlashcardDeck,
    MCQOption,
    MCQResult,
    Question,
    RubricCriterion,
    Section,
    Student,
    StudentAnswer,
    Submission,
    User,
)
from scripts.demo_content import ASSIGNMENTS, DECKS, EXAMS, SECTIONS, TEACHER

FEEDBACK = [
    "Strong and accurate, with the key points clearly explained.",
    "Good understanding. Add more detail and a concrete example.",
    "The idea is there, but important points are missing.",
]


def level(skill: float) -> int:
    return 0 if skill > 0.8 else 1 if skill > 0.6 else 2


def share(skill: float) -> float:
    return (0.95, 0.7, 0.35)[level(skill)]


async def add(db, *rows):
    db.add_all(rows)
    await db.flush()
    return rows[0]


async def add_criteria(db, criteria, **parent):
    total = sum(marks for *_, marks in criteria)
    return [
        await add(
            db,
            RubricCriterion(
                criterion_name=name,
                description=description,
                keywords=keywords,
                marks=marks,
                weight=marks / total,
                **parent,
            ),
        )
        for name, description, keywords, marks in criteria
    ]


async def add_scores(db, evaluation, criteria, skill) -> float:
    total = 0.0
    for criterion in criteria:
        score = round(criterion.marks * share(skill) * 2) / 2
        total += score
        db.add(
            CriterionScore(
                evaluation_id=evaluation.id,
                criterion_id=criterion.id,
                score=score,
                feedback=FEEDBACK[level(skill)],
                similarity_score=share(skill),
            )
        )
    return total


async def add_exam(db, teacher, section, students, spec, now, chance):
    graded = "graded_days_ago" in spec
    if graded:
        day = now - timedelta(days=spec["graded_days_ago"])
        start, end, status = day - timedelta(hours=1), day + timedelta(hours=1), ExamStatus.evaluated
    elif spec.get("draft"):
        start, end = now + timedelta(days=21), now + timedelta(days=21, hours=3)
        status = ExamStatus.draft
    else:
        start, end = now - timedelta(hours=1), now + timedelta(days=spec["open_for_days"])
        status = ExamStatus.active

    essay = spec.get("essay")
    total = 2 * len(spec["mcqs"]) + (sum(c[3] for c in essay["criteria"]) if essay else 0)
    exam = await add(
        db,
        Exam(
            title=spec["title"],
            subject=spec["subject"],
            exam_type=ExamType(spec["type"]),
            section_id=section.id,
            teacher_id=teacher.id,
            duration_minutes=spec["minutes"],
            total_marks=total,
            start_time=start,
            end_time=end,
            status=status,
            created_at=min(start, now) - timedelta(days=4),
        ),
    )

    questions = []
    for index, item in enumerate(spec["mcqs"], start=1):
        question = await add(
            db,
            Question(
                exam_id=exam.id,
                question_type=QuestionType.mcq,
                question_text=item["text"],
                marks=2,
                difficulty=Difficulty.medium,
                bloom_level=BloomLevel.understand,
                order_index=index,
            ),
        )
        texts = [item["correct"], *item["others"]]
        chance.shuffle(texts)
        options = [
            MCQOption(
                question_id=question.id,
                option_text=text,
                is_correct=text == item["correct"],
                option_order=order,
            )
            for order, text in enumerate(texts, start=1)
        ]
        await add(db, *options)
        questions.append((question, options))

    written, criteria = None, []
    if essay:
        written = await add(
            db,
            Question(
                exam_id=exam.id,
                question_type=QuestionType.subjective,
                question_text=essay["text"],
                model_answer=essay["model"],
                marks=sum(c[3] for c in essay["criteria"]),
                difficulty=Difficulty.medium,
                bloom_level=BloomLevel.analyze,
                order_index=len(questions) + 1,
            ),
        )
        criteria = await add_criteria(db, essay["criteria"], question_id=written.id)

    if not graded:
        return

    for student, skill in students:
        began = day - timedelta(minutes=chance.randint(20, 55))
        submission = await add(
            db,
            Submission(
                exam_id=exam.id,
                student_id=student.id,
                started_at=began,
                submitted_at=began + timedelta(minutes=chance.randint(8, 14)),
                status=SubmissionStatus.evaluated,
            ),
        )
        evaluation = await add(db, Evaluation(submission_id=submission.id, total_score=0.0))
        score = 0.0
        for question, options in questions:
            right = chance.random() < skill
            picked = chance.choice([o for o in options if o.is_correct == right])
            db.add(StudentAnswer(submission_id=submission.id, question_id=question.id, selected_option_id=picked.id))
            db.add(
                MCQResult(
                    evaluation_id=evaluation.id,
                    question_id=question.id,
                    is_correct=right,
                    similarity_score=1.0 if right else 0.0,
                    explanation="Correct option selected." if right else "Incorrect option selected.",
                )
            )
            score += question.marks if right else 0
        if written:
            db.add(
                StudentAnswer(
                    submission_id=submission.id,
                    question_id=written.id,
                    answer_text=essay["answers"][level(skill)],
                )
            )
            score += await add_scores(db, evaluation, criteria, skill)
        submission.total_score = score
        evaluation.total_score = score


async def add_assignment(db, teacher, section, students, spec, now, chance):
    graded = "graded_days_ago" in spec
    due = now - timedelta(days=spec["graded_days_ago"]) if graded else now + timedelta(days=spec["open_for_days"])
    total = sum(c[3] for c in spec["criteria"])
    assignment = await add(
        db,
        Assignment(
            title=spec["title"],
            instructions=spec["instructions"],
            model_answer=spec["model"],
            total_marks=total,
            section_id=section.id,
            teacher_id=teacher.id,
            due_at=due,
            status=AssignmentStatus.closed if graded else AssignmentStatus.active,
            created_at=min(due, now) - timedelta(days=9),
        ),
    )
    criteria = await add_criteria(db, spec["criteria"], assignment_id=assignment.id)

    if not graded:
        return

    for student, skill in students:
        when = due - timedelta(hours=chance.randint(3, 50))
        submission = await add(
            db,
            AssignmentSubmission(
                assignment_id=assignment.id,
                student_id=student.id,
                status=SubmissionStatus.evaluated,
                submitted_at=when,
                created_at=when,
            ),
        )
        text = spec["answers"][level(skill)]
        db.add(
            AnswerAttachment(
                assignment_submission_id=submission.id,
                filename="report.txt",
                content_type="text/plain",
                size_bytes=len(text.encode()),
                content=text.encode(),
                extracted_text=text,
                extraction_status=ExtractionStatus.ok,
                word_count=len(text.split()),
                uploaded_at=when,
            )
        )
        evaluation = await add(db, Evaluation(assignment_submission_id=submission.id, total_score=0.0))
        score = await add_scores(db, evaluation, criteria, skill)
        submission.raw_score = submission.total_score = evaluation.total_score = score


def demo_emails() -> list[str]:
    return [TEACHER[0], *(email for s in SECTIONS for email, *_ in s["students"])]


async def seed(password: str) -> bool:
    chance = random.Random(7)
    now = datetime.now(timezone.utc)
    async with AsyncSessionLocal() as db:
        if await db.scalar(select(User.id).where(User.email.in_(demo_emails())).limit(1)):
            return False
        hashed = hash_password(password)
        teacher = await add(
            db,
            User(email=TEACHER[0], full_name=TEACHER[1], role=UserRole.teacher, password_hash=hashed),
        )
        rooms = {}
        for spec in SECTIONS:
            section = await add(
                db,
                Section(
                    name=spec["name"],
                    department="Computer Science",
                    semester=spec["semester"],
                    teacher_id=teacher.id,
                ),
            )
            students = []
            for index, (email, full_name, skill) in enumerate(spec["students"], start=1):
                user = await add(
                    db,
                    User(email=email, full_name=full_name, role=UserRole.student, password_hash=hashed),
                )
                student = await add(
                    db,
                    Student(
                        user_id=user.id,
                        roll_number=f"{spec['rolls']}-{index:02d}",
                        section_id=section.id,
                        department="Computer Science",
                        semester=spec["semester"],
                    ),
                )
                students.append((student, skill))
                if index == 1:
                    for title, cards in DECKS:
                        deck = await add(
                            db,
                            FlashcardDeck(
                                user_id=user.id,
                                title=title,
                                source_filename=f"{title}.txt",
                                source_text=" ".join(answer for _, answer in cards),
                            ),
                        )
                        db.add_all(
                            Flashcard(deck_id=deck.id, question=q, answer=a, order_index=i)
                            for i, (q, a) in enumerate(cards)
                        )
            rooms[spec["name"]] = (section, students)

        for spec in EXAMS:
            await add_exam(db, teacher, *rooms[spec["section"]], spec, now, chance)
        for spec in ASSIGNMENTS:
            await add_assignment(db, teacher, *rooms[spec["section"]], spec, now, chance)
        await db.commit()
    return True


async def remove() -> int:
    async with AsyncSessionLocal() as db:
        users = (await db.scalars(select(User).where(User.email.in_(demo_emails())))).all()
        ids = [user.id for user in users]
        await db.execute(delete(Section).where(Section.teacher_id.in_(ids)))
        await db.execute(delete(User).where(User.id.in_(ids)))
        await db.commit()
    return len(ids)


async def run(removing: bool, password: str) -> str:
    try:
        if removing:
            return f"Removed {await remove()} demo account(s) and their data."
        if not await seed(password):
            return "Demo data is already there. Use --remove first to reload it."
        return f"Demo data added. Sign in as {TEACHER[0]} or {SECTIONS[0]['students'][0][0]}."
    finally:
        await engine.dispose()


def main() -> int:
    parser = argparse.ArgumentParser(description="Add or remove demo data.")
    parser.add_argument("--remove", action="store_true", help="delete the demo data")
    args = parser.parse_args()
    password = ""
    if not args.remove:
        password = os.environ.get("SEED_PASSWORD") or getpass.getpass("Password for the demo accounts (at least 8 characters): ")
        if len(password) < 8:
            print("Use at least 8 characters.")
            return 1
    print(asyncio.run(run(args.remove, password)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
