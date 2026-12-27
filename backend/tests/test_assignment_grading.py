import uuid

import pytest
from sqlalchemy import func, select

from graph import nodes
from models.enums import ExtractionStatus, SubmissionStatus
from models.models import AssignmentSubmission, CriterionScore, Evaluation
from services.ai_service import ai_service, normalise_mark
from tests.test_grading_graph import _StubLLM


@pytest.fixture(autouse=True)
def stub_llm(monkeypatch):
    monkeypatch.setattr(nodes, "get_chat_model", lambda *a, **k: _StubLLM())


def test_submission_text_is_numbered_for_line_feedback():
    from graph.nodes import _number_submission_lines

    numbered = _number_submission_lines("First point\nSecond wrong point")
    assert "Line 1: First point" in numbered
    assert "Line 2: Second wrong point" in numbered


def test_criterion_feedback_always_has_three_labeled_sections():
    from graph.nodes import _format_criterion_feedback

    feedback = _format_criterion_feedback(
        "How to improve: Write out Softmax(QKᵀ / √dk)V explicitly.",
        score=2.0,
        maximum=5.0,
        description="Explain the attention calculation.",
    )

    assert feedback.index("What went well:") < feedback.index(
        "Why marks were deducted:"
    ) < feedback.index("How to improve:")
    assert "Write out Softmax(QKᵀ / √dk)V explicitly." in feedback
    assert "Explain the attention calculation." in feedback


def test_normalise_mark_scales_to_total():
    assert normalise_mark(48.0, 60.0, 100.0) == 80.0


def test_normalise_mark_is_identity_when_totals_match():
    assert normalise_mark(7.5, 10.0, 10.0) == 7.5


def test_normalise_mark_handles_zero_criteria_total():
    assert normalise_mark(5.0, 0.0, 10.0) == 0.0


async def test_grades_from_uploaded_document(db, make_assignment_submission):
    submission = await make_assignment_submission(
        status=SubmissionStatus.submitted, with_document=True
    )
    await ai_service.evaluate_assignment_submission(submission.id, db)
    await db.refresh(submission)
    assert submission.status == SubmissionStatus.submitted
    assert submission.raw_score is not None
    assert submission.total_score is not None


async def test_criterion_scores_are_persisted(db, make_assignment_submission):
    submission = await make_assignment_submission(
        status=SubmissionStatus.submitted, with_document=True
    )
    await ai_service.evaluate_assignment_submission(submission.id, db)
    count = await db.scalar(
        select(func.count(CriterionScore.id))
        .join(Evaluation, CriterionScore.evaluation_id == Evaluation.id)
        .where(Evaluation.assignment_submission_id == submission.id)
    )
    assert count == 2


async def test_double_grade_creates_one_evaluation(db, make_assignment_submission):
    submission = await make_assignment_submission(
        status=SubmissionStatus.submitted, with_document=True
    )
    await ai_service.evaluate_assignment_submission(submission.id, db)
    await ai_service.evaluate_assignment_submission(submission.id, db)
    count = await db.scalar(
        select(func.count(Evaluation.id)).where(
            Evaluation.assignment_submission_id == submission.id
        )
    )
    assert count == 1


async def test_mark_is_normalised_when_rubric_total_differs(
    db, make_assignment, make_assignment_submission
):
    assignment = await make_assignment(total_marks=100.0, criteria_marks=[30.0, 30.0])
    submission = await make_assignment_submission(
        assignment=assignment, status=SubmissionStatus.submitted, with_document=True
    )
    await ai_service.evaluate_assignment_submission(submission.id, db)
    await db.refresh(submission)
    assert submission.total_score == pytest.approx(submission.raw_score / 60.0 * 100.0)


async def test_normalised_mark_flags_review(db, make_assignment, make_assignment_submission):
    assignment = await make_assignment(total_marks=100.0, criteria_marks=[30.0, 30.0])
    submission = await make_assignment_submission(
        assignment=assignment, status=SubmissionStatus.submitted, with_document=True
    )
    await ai_service.evaluate_assignment_submission(submission.id, db)
    evaluation = await db.scalar(
        select(Evaluation).where(Evaluation.assignment_submission_id == submission.id)
    )
    assert evaluation.needs_review is True
    assert "scaled" in evaluation.review_reason


async def test_low_quality_document_flags_review(db, make_assignment_submission):
    submission = await make_assignment_submission(
        status=SubmissionStatus.submitted,
        with_document=True,
        extraction_status=ExtractionStatus.low_quality,
    )
    await ai_service.evaluate_assignment_submission(submission.id, db)
    evaluation = await db.scalar(
        select(Evaluation).where(Evaluation.assignment_submission_id == submission.id)
    )
    assert evaluation.needs_review is True


async def test_assignment_with_no_criteria_flags_review(
    db, make_assignment, make_assignment_submission
):
    assignment = await make_assignment(criteria=[])
    submission = await make_assignment_submission(
        assignment=assignment, status=SubmissionStatus.submitted, with_document=True
    )
    await ai_service.evaluate_assignment_submission(submission.id, db)
    await db.refresh(submission)
    evaluation = await db.scalar(
        select(Evaluation).where(Evaluation.assignment_submission_id == submission.id)
    )
    assert evaluation.needs_review is True
    assert submission.total_score == 0.0


async def _seed_submitted_assignment(db):
    from datetime import datetime, timedelta, timezone

    from core.security import hash_password
    from models.enums import AssignmentStatus, UserRole
    from models.models import (
        AnswerAttachment,
        Assignment,
        AssignmentSubmission,
        RubricCriterion,
        Section,
        Student,
        User,
    )

    now = datetime.now(timezone.utc)
    teacher = User(
        email=f"t{uuid.uuid4().hex[:8]}@example.com",
        password_hash=hash_password("password123"),
        role=UserRole.teacher,
        full_name="Teacher",
    )
    db.add(teacher)
    await db.flush()
    section = Section(
        name="A", department="CS", semester="Fall", teacher_id=teacher.id
    )
    db.add(section)
    await db.flush()
    student_user = User(
        email=f"s{uuid.uuid4().hex[:8]}@example.com",
        password_hash=hash_password("password123"),
        role=UserRole.student,
        full_name="Student",
    )
    db.add(student_user)
    await db.flush()
    student = Student(
        user_id=student_user.id,
        roll_number=uuid.uuid4().hex[:8],
        section_id=section.id,
        department="CS",
        semester="Fall",
    )
    db.add(student)
    await db.flush()
    assignment = Assignment(
        title="Essay",
        instructions="Explain photosynthesis.",
        model_answer="Plants convert light into glucose.",
        total_marks=10.0,
        section_id=section.id,
        teacher_id=teacher.id,
        due_at=now + timedelta(days=7),
        status=AssignmentStatus.active,
    )
    db.add(assignment)
    await db.flush()
    db.add(
        RubricCriterion(
            assignment_id=assignment.id,
            criterion_name="Accuracy",
            description="Accuracy",
            keywords="photosynthesis,glucose",
            marks=10.0,
            weight=1.0,
        )
    )
    submission = AssignmentSubmission(
        assignment_id=assignment.id,
        student_id=student.id,
        status=SubmissionStatus.submitted,
        submitted_at=now,
    )
    db.add(submission)
    await db.flush()
    text = "photosynthesis glucose " + "detail " * 30
    db.add(
        AnswerAttachment(
            assignment_submission_id=submission.id,
            filename="essay.txt",
            content_type="text/plain",
            size_bytes=len(text),
            content=text.encode(),
            extracted_text=text,
            extraction_status=ExtractionStatus.ok,
            word_count=len(text.split()),
        )
    )
    submission_id = submission.id
    await db.commit()
    return submission_id


async def test_grading_failure_is_recorded_and_retryable(file_db, monkeypatch):
    def outage(*args, **kwargs):
        raise RuntimeError("provider unreachable")

    monkeypatch.setattr(nodes, "get_chat_model", outage)
    submission_id = await _seed_submitted_assignment(file_db)

    await ai_service.evaluate_assignment_submission(submission_id, file_db)

    refreshed = await file_db.scalar(
        select(AssignmentSubmission).where(AssignmentSubmission.id == submission_id)
    )
    await file_db.refresh(refreshed)
    assert refreshed.status == SubmissionStatus.grading_failed
    assert refreshed.total_score is None

    marker = await file_db.scalar(
        select(Evaluation).where(Evaluation.assignment_submission_id == submission_id)
    )
    assert marker is not None
    assert marker.needs_review is True


async def test_failed_assignment_grading_can_be_retried(file_db, monkeypatch):
    def outage(*args, **kwargs):
        raise RuntimeError("provider unreachable")

    monkeypatch.setattr(nodes, "get_chat_model", outage)
    submission_id = await _seed_submitted_assignment(file_db)
    await ai_service.evaluate_assignment_submission(submission_id, file_db)

    monkeypatch.setattr(nodes, "get_chat_model", lambda *a, **k: _StubLLM())
    await ai_service.evaluate_assignment_submission(submission_id, file_db)

    refreshed = await file_db.scalar(
        select(AssignmentSubmission).where(AssignmentSubmission.id == submission_id)
    )
    await file_db.refresh(refreshed)
    assert refreshed.status == SubmissionStatus.submitted
    count = await file_db.scalar(
        select(func.count(Evaluation.id)).where(
            Evaluation.assignment_submission_id == submission_id
        )
    )
    assert count == 1


async def test_grades_directly_from_document_when_text_not_extracted(
    db, make_assignment, make_student
):
    from datetime import datetime, timezone
    from langchain_core.messages import HumanMessage
    from models.models import AnswerAttachment
    from tests.test_grading_graph import _StubStructuredLLM

    assignment = await make_assignment()
    student = await make_student(section=assignment.section)
    submission = AssignmentSubmission(
        assignment_id=assignment.id,
        student_id=student.id,
        status=SubmissionStatus.submitted,
    )
    db.add(submission)
    await db.flush()

    raw_pdf = b"%PDF-1.4\n%scanned-image-only-content"
    db.add(
        AnswerAttachment(
            assignment_submission_id=submission.id,
            filename="scan.pdf",
            content_type="application/pdf",
            size_bytes=len(raw_pdf),
            content=raw_pdf,
            extracted_text=None,
            extraction_status=ExtractionStatus.no_text,
            word_count=0,
            uploaded_at=datetime.now(timezone.utc),
        )
    )
    await db.flush()

    _StubStructuredLLM.last_prompt = None
    await ai_service.evaluate_assignment_submission(submission.id, db)
    await db.refresh(submission)

    assert submission.status == SubmissionStatus.submitted
    assert submission.raw_score is not None
    assert submission.total_score is not None

    evaluation = await db.scalar(
        select(Evaluation).where(Evaluation.assignment_submission_id == submission.id)
    )
    assert evaluation.needs_review is True
    assert "directly from the file" in evaluation.review_reason

    sent = _StubStructuredLLM.last_prompt
    assert isinstance(sent, list) and len(sent) == 1
    assert isinstance(sent[0], HumanMessage)
    assert any(
        isinstance(part, dict)
        and part.get("type") == "media"
        and part.get("mime_type") == "application/pdf"
        and part.get("data") == raw_pdf
        for part in sent[0].content
    )


async def test_grades_extracted_text_without_sending_raw_document(
    db, make_assignment_submission
):
    from tests.test_grading_graph import _StubStructuredLLM

    submission = await make_assignment_submission(
        status=SubmissionStatus.submitted, with_document=True
    )
    _StubStructuredLLM.last_prompt = None
    await ai_service.evaluate_assignment_submission(submission.id, db)

    assert isinstance(_StubStructuredLLM.last_prompt, str)
