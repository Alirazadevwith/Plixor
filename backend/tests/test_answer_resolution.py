from models.enums import ExtractionStatus
import uuid

from models.models import AnswerAttachment, AssignmentSubmission, StudentAnswer
from services.answer_resolution import (
    resolve_assignment_answer,
    resolve_effective_answer,
)


def answer(text=None, extracted=None, status=ExtractionStatus.ok) -> StudentAnswer:
    """An unpersisted StudentAnswer, optionally carrying an attachment."""
    a = StudentAnswer(answer_text=text)
    a.attachment = (
        AnswerAttachment(
            filename="essay.pdf",
            content_type="application/pdf",
            size_bytes=1,
            content=b"x",
            extracted_text=extracted,
            extraction_status=status,
        )
        if extracted is not None
        else None
    )
    return a


def test_typed_text_only():
    assert resolve_effective_answer(answer(text="typed")) == "typed"


def test_extracted_text_only():
    assert resolve_effective_answer(answer(text=None, extracted="from pdf")) == "from pdf"


def test_both_are_concatenated():
    assert resolve_effective_answer(answer(text="note", extracted="essay")) == "note\n\nessay"


def test_failed_extraction_contributes_nothing():
    a = answer(text="note", extracted="garbage", status=ExtractionStatus.failed)
    assert resolve_effective_answer(a) == "note"


def test_low_quality_attachment_still_contributes():
    a = answer(text="note", extracted="essay body", status=ExtractionStatus.low_quality)
    assert resolve_effective_answer(a) == "note\n\nessay body"


def test_insufficient_text_contributes_nothing():
    a = answer(text="", extracted="two words", status=ExtractionStatus.insufficient_text)
    assert resolve_effective_answer(a) == ""


def test_no_text_extraction_contributes_nothing():
    a = answer(text="note", extracted="", status=ExtractionStatus.no_text)
    assert resolve_effective_answer(a) == "note"


def test_unreadable_attachment_with_no_typed_text_is_empty():
    a = answer(text=None, extracted="junk", status=ExtractionStatus.unsupported)
    assert resolve_effective_answer(a) == ""


def test_no_answer_is_empty_string():
    assert resolve_effective_answer(None) == ""


def test_blank_typed_text_is_not_padded_into_the_result():
    assert resolve_effective_answer(answer(text="   ", extracted="essay")) == "essay"


def test_assignment_documents_are_combined_for_grading():
    submission = AssignmentSubmission(
        assignment_id=uuid.uuid4(),
        student_id=uuid.uuid4(),
        attachments=[
            AnswerAttachment(
                filename="first.txt",
                content_type="text/plain",
                size_bytes=1,
                content=b"x",
                extracted_text="first answer",
                extraction_status=ExtractionStatus.ok,
            ),
            AnswerAttachment(
                filename="second.txt",
                content_type="text/plain",
                size_bytes=1,
                content=b"x",
                extracted_text="second answer",
                extraction_status=ExtractionStatus.low_quality,
            ),
        ],
    )

    assert resolve_assignment_answer(submission) == "first answer\n\nsecond answer"
