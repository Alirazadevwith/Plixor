import pytest
from sqlalchemy import inspect
from sqlalchemy.exc import IntegrityError

from models.models import AssignmentSubmission, Evaluation, RubricCriterion, AnswerAttachment


async def test_assignment_submission_is_unique_per_student(db, make_assignment, make_student):
    a = await make_assignment()
    s = await make_student(section=a.section)
    db.add(AssignmentSubmission(assignment_id=a.id, student_id=s.id))
    await db.flush()
    db.add(AssignmentSubmission(assignment_id=a.id, student_id=s.id))
    with pytest.raises(IntegrityError):
        await db.flush()


async def test_criterion_requires_exactly_one_parent(db, make_assignment, make_question):
    a = await make_assignment()
    q = await make_question()
    db.add(RubricCriterion(
        question_id=q.id, assignment_id=a.id, criterion_name="x",
        description="x", keywords="x", marks=1.0, weight=1.0,
    ))
    with pytest.raises(IntegrityError):
        await db.flush()


async def test_criterion_with_no_parent_is_rejected(db):
    db.add(RubricCriterion(criterion_name="x", description="x", keywords="x", marks=1.0, weight=1.0))
    with pytest.raises(IntegrityError):
        await db.flush()


async def test_evaluation_requires_exactly_one_parent(db, make_submission, make_assignment_submission):
    submission = await make_submission()
    assignment_submission = await make_assignment_submission()
    db.add(Evaluation(
        submission_id=submission.id,
        assignment_submission_id=assignment_submission.id,
        total_score=1.0,
    ))
    with pytest.raises(IntegrityError):
        await db.flush()


async def test_evaluation_with_no_parent_is_rejected(db):
    db.add(Evaluation(total_score=1.0))
    with pytest.raises(IntegrityError):
        await db.flush()


async def test_attachment_requires_exactly_one_parent(db, make_answer, make_submission, make_question,
                                                        make_assignment_submission):
    submission = await make_submission()
    question = await make_question(exam=submission.exam)
    answer = await make_answer(submission, question)
    assignment_submission = await make_assignment_submission()
    db.add(AnswerAttachment(
        answer_id=answer.id,
        assignment_submission_id=assignment_submission.id,
        filename="x.txt", content_type="text/plain", size_bytes=1,
        content=b"x", extraction_status="ok",
    ))
    with pytest.raises(IntegrityError):
        await db.flush()


async def test_attachment_content_is_deferred(db, make_assignment_submission):
    assignment_submission = await make_assignment_submission(with_document=True)
    await db.refresh(assignment_submission, attribute_names=["attachments"])
    attachment_id = assignment_submission.attachments[0].id
    db.expire_all()
    loaded = await db.get(AnswerAttachment, attachment_id)
    assert "content" in inspect(loaded).unloaded


async def test_assignment_submission_accepts_multiple_documents(
    db, make_assignment_submission
):
    submission = await make_assignment_submission(with_document=True)
    db.add(
        AnswerAttachment(
            assignment_submission_id=submission.id,
            filename="second.txt",
            content_type="text/plain",
            size_bytes=1,
            content=b"x",
            extracted_text="second document text",
            extraction_status="ok",
        )
    )
    await db.flush()
    await db.refresh(submission, attribute_names=["attachments"])

    assert [attachment.filename for attachment in submission.attachments] == [
        "submission.txt",
        "second.txt",
    ]
