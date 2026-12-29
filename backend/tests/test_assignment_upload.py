from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from sqlalchemy import func, select

from graph import nodes
from models.enums import AssignmentStatus, ExtractionStatus, SubmissionStatus
from models.models import AnswerAttachment, AssignmentSubmission, Evaluation
from services.ai_service import ai_service
from services.exam_lifecycle import process_due_assignments
from tests.conftest import auth_headers
from tests.test_grading_graph import _StubLLM

FIXTURES = Path(__file__).parent / "fixtures"


def read_fixture(name):
    return (FIXTURES / name).read_bytes()


def _long_text(words=40):
    return ("photosynthesis glucose light chlorophyll " + "detail " * words).encode()


@pytest.fixture(autouse=True)
def stub_llm(monkeypatch):
    monkeypatch.setattr(nodes, "get_chat_model", lambda *a, **k: _StubLLM())


async def test_upload_creates_draft_and_returns_word_count(
    client, make_assignment, make_student
):
    assignment = await make_assignment()
    student = await make_student(section=assignment.section)
    res = await client.post(
        f"/api/assignments/{assignment.id}/document",
        files={"file": ("essay.txt", _long_text())},
        headers=auth_headers(student.user),
    )
    assert res.status_code == 201
    body = res.json()
    assert body["extraction_status"] == "ok"
    assert body["word_count"] > 20


async def test_multiple_documents_can_be_uploaded_and_removed_individually(
    client, make_assignment, make_student
):
    assignment = await make_assignment()
    student = await make_student(section=assignment.section)
    headers = auth_headers(student.user)
    url = f"/api/assignments/{assignment.id}/document"

    first = await client.post(
        url,
        files={"file": ("first.txt", _long_text())},
        headers=headers,
    )
    second = await client.post(
        url,
        files={"file": ("second.txt", _long_text())},
        headers=headers,
    )
    assert first.status_code == second.status_code == 201

    current = await client.get(
        f"/api/assignments/{assignment.id}/my-submission",
        headers=headers,
    )
    assert [item["filename"] for item in current.json()["documents"]] == [
        "first.txt",
        "second.txt",
    ]

    removed = await client.delete(
        f"/api/assignments/{assignment.id}/documents/{first.json()['id']}",
        headers=headers,
    )
    assert removed.status_code == 204
    current = await client.get(
        f"/api/assignments/{assignment.id}/my-submission",
        headers=headers,
    )
    assert [item["filename"] for item in current.json()["documents"]] == [
        "second.txt",
    ]


async def test_upload_refused_below_word_floor(client, make_assignment, make_student):
    assignment = await make_assignment()
    student = await make_student(section=assignment.section)
    res = await client.post(
        f"/api/assignments/{assignment.id}/document",
        files={"file": ("tiny.txt", b"only three words")},
        headers=auth_headers(student.user),
    )
    assert res.status_code == 400
    assert "3 words" in res.json()["detail"]


async def test_scanned_pdf_accepted_for_model_fallback(
    client, make_assignment, make_student
):
    assignment = await make_assignment()
    student = await make_student(section=assignment.section)
    res = await client.post(
        f"/api/assignments/{assignment.id}/document",
        files={"file": ("scan.pdf", read_fixture("image_only.pdf"))},
        headers=auth_headers(student.user),
    )
    assert res.status_code == 201
    body = res.json()
    assert body["extraction_status"] == "no_text"
    assert body["word_count"] == 0


async def test_empty_file_still_refused_at_upload(client, make_assignment, make_student):
    assignment = await make_assignment()
    student = await make_student(section=assignment.section)
    res = await client.post(
        f"/api/assignments/{assignment.id}/document",
        files={"file": ("empty.pdf", b"")},
        headers=auth_headers(student.user),
    )
    assert res.status_code == 400


async def test_encrypted_pdf_refused_at_upload(client, make_assignment, make_student):
    assignment = await make_assignment()
    student = await make_student(section=assignment.section)
    res = await client.post(
        f"/api/assignments/{assignment.id}/document",
        files={"file": ("locked.pdf", read_fixture("encrypted.pdf"))},
        headers=auth_headers(student.user),
    )
    assert res.status_code == 400
    assert "password" in res.json()["detail"].lower()


async def test_student_from_other_section_cannot_upload(
    client, make_assignment, make_student
):
    assignment = await make_assignment()
    outsider = await make_student()
    res = await client.post(
        f"/api/assignments/{assignment.id}/document",
        files={"file": ("essay.txt", _long_text())},
        headers=auth_headers(outsider.user),
    )
    assert res.status_code == 403


async def test_adding_another_document_keeps_previous_document(
    db, client, make_assignment, make_student
):
    assignment = await make_assignment()
    student = await make_student(section=assignment.section)
    url = f"/api/assignments/{assignment.id}/document"
    for name in ("first.txt", "second.txt"):
        res = await client.post(
            url, files={"file": (name, _long_text())}, headers=auth_headers(student.user)
        )
        assert res.status_code == 201

    submission = await db.scalar(
        select(AssignmentSubmission).where(
            AssignmentSubmission.assignment_id == assignment.id
        )
    )
    count = await db.scalar(
        select(func.count(AnswerAttachment.id)).where(
            AnswerAttachment.assignment_submission_id == submission.id
        )
    )
    assert count == 2


async def test_turn_in_requires_a_document(client, make_assignment, make_student):
    assignment = await make_assignment()
    student = await make_student(section=assignment.section)
    res = await client.post(
        f"/api/assignments/{assignment.id}/turn-in", headers=auth_headers(student.user)
    )
    assert res.status_code == 400


async def test_turn_in_schedules_grading(client, make_assignment, make_student, monkeypatch):
    calls = []

    async def record(sid, db=None):
        calls.append(sid)

    monkeypatch.setattr(ai_service, "evaluate_assignment_submission", record)

    assignment = await make_assignment()
    student = await make_student(section=assignment.section)
    await client.post(
        f"/api/assignments/{assignment.id}/document",
        files={"file": ("essay.txt", _long_text())},
        headers=auth_headers(student.user),
    )
    res = await client.post(
        f"/api/assignments/{assignment.id}/turn-in", headers=auth_headers(student.user)
    )
    assert res.status_code == 200
    assert res.json()["status"] == "submitted"
    assert len(calls) == 1


async def test_turn_in_after_due_is_rejected_when_no_late_cutoff_is_set(
    client, make_assignment, make_student
):
    past = datetime.now(timezone.utc) - timedelta(days=1)
    assignment = await make_assignment(due_at=past, cutoff_at=None)
    student = await make_student(section=assignment.section)
    res = await client.post(
        f"/api/assignments/{assignment.id}/turn-in", headers=auth_headers(student.user)
    )
    assert res.status_code == 400


async def test_turn_in_after_cutoff_is_rejected(client, make_assignment, make_student):
    past = datetime.now(timezone.utc) - timedelta(days=2)
    assignment = await make_assignment(due_at=past, cutoff_at=past)
    student = await make_student(section=assignment.section)
    res = await client.post(
        f"/api/assignments/{assignment.id}/turn-in", headers=auth_headers(student.user)
    )
    assert res.status_code == 400


async def test_late_turn_in_is_flagged_before_configured_cutoff(
    client, make_assignment, make_student, monkeypatch
):
    monkeypatch.setattr(
        ai_service, "evaluate_assignment_submission", lambda *a, **k: None
    )
    now = datetime.now(timezone.utc)
    assignment = await make_assignment(
        due_at=now - timedelta(hours=1), cutoff_at=now + timedelta(hours=1)
    )
    student = await make_student(section=assignment.section)
    await client.post(
        f"/api/assignments/{assignment.id}/document",
        files={"file": ("essay.txt", _long_text())},
        headers=auth_headers(student.user),
    )
    res = await client.post(
        f"/api/assignments/{assignment.id}/turn-in", headers=auth_headers(student.user)
    )
    assert res.status_code == 200
    assert res.json()["is_late"] is True


async def test_upload_is_rejected_after_deadline(client, make_assignment, make_student):
    past = datetime.now(timezone.utc) - timedelta(days=1)
    assignment = await make_assignment(due_at=past)
    student = await make_student(section=assignment.section)
    res = await client.post(
        f"/api/assignments/{assignment.id}/document",
        files={"file": ("essay.txt", _long_text())},
        headers=auth_headers(student.user),
    )
    assert res.status_code == 400


async def test_expired_unsubmitted_assignment_is_reported_closed(
    client, make_assignment, make_student
):
    past = datetime.now(timezone.utc) - timedelta(days=1)
    assignment = await make_assignment(due_at=past)
    student = await make_student(section=assignment.section)

    res = await client.get(
        "/api/assignments/student/available", headers=auth_headers(student.user)
    )

    assert res.status_code == 200
    row = next(item for item in res.json() if item["id"] == str(assignment.id))
    assert row["state"] == "closed"


async def test_extending_active_assignment_clears_submissions(
    client, db, make_assignment, make_student
):
    old_deadline = datetime.now(timezone.utc) + timedelta(hours=1)
    assignment = await make_assignment(status=AssignmentStatus.active, due_at=old_deadline)
    student = await make_student(section=assignment.section)
    old_submission = AssignmentSubmission(
        assignment_id=assignment.id,
        student_id=student.id,
        status=SubmissionStatus.evaluated,
        raw_score=8.0,
        total_score=8.0,
        submitted_at=datetime.now(timezone.utc),
    )
    db.add(old_submission)
    await db.flush()
    later = old_deadline + timedelta(days=7)

    res = await client.put(
        f"/api/assignments/{assignment.id}",
        json={
            "title": assignment.title,
            "instructions": assignment.instructions,
            "model_answer": assignment.model_answer,
            "total_marks": assignment.total_marks,
            "section_id": str(assignment.section_id),
            "due_at": later.isoformat(),
            "cutoff_at": None,
        },
        headers=auth_headers(assignment.teacher),
    )
    assert res.status_code == 200

    available = await client.get(
        "/api/assignments/student/available",
        headers=auth_headers(student.user),
    )
    row = next(item for item in available.json() if item["id"] == str(assignment.id))
    assert row["status"] == "active"
    assert row["state"] == "not_started"


async def test_reopening_assignment_returns_active_and_clears_submissions(
    client, db, make_assignment, make_student
):
    past = datetime.now(timezone.utc) - timedelta(days=1)
    assignment = await make_assignment(status=AssignmentStatus.closed, due_at=past)
    student = await make_student(section=assignment.section)
    old_submission = AssignmentSubmission(
        assignment_id=assignment.id,
        student_id=student.id,
        status=SubmissionStatus.evaluated,
        raw_score=8.0,
        total_score=8.0,
        submitted_at=datetime.now(timezone.utc),
    )
    db.add(old_submission)
    await db.flush()
    db.add(Evaluation(
        assignment_submission_id=old_submission.id,
        total_score=8.0,
        needs_review=False,
    ))
    await db.flush()
    later = datetime.now(timezone.utc) + timedelta(days=7)

    res = await client.put(
        f"/api/assignments/{assignment.id}",
        json={
            "title": assignment.title,
            "instructions": assignment.instructions,
            "model_answer": assignment.model_answer,
            "total_marks": assignment.total_marks,
            "section_id": str(assignment.section_id),
            "due_at": later.isoformat(),
            "cutoff_at": None,
        },
        headers=auth_headers(assignment.teacher),
    )
    assert res.status_code == 200

    available = await client.get(
        "/api/assignments/student/available",
        headers=auth_headers(student.user),
    )
    assert available.status_code == 200
    row = next(item for item in available.json() if item["id"] == str(assignment.id))
    assert row["status"] == "active"
    assert row["state"] == "not_started"

    remaining_submission = await db.scalar(
        select(AssignmentSubmission).where(
            AssignmentSubmission.assignment_id == assignment.id
        )
    )
    assert remaining_submission is None
    remaining_evaluation = await db.scalar(
        select(Evaluation).where(
            Evaluation.assignment_submission_id == old_submission.id
        )
    )
    assert remaining_evaluation is None


async def test_lifecycle_worker_closes_assignment_at_final_deadline(db, make_assignment):
    past = datetime.now(timezone.utc) - timedelta(minutes=1)
    assignment = await make_assignment(due_at=past, cutoff_at=None)

    closed_count = await process_due_assignments(db)

    assert closed_count == 1
    assert assignment.status == AssignmentStatus.closed


async def test_lifecycle_worker_zero_grades_absent_but_leaves_drafts_ungraded(
    db, client, make_assignment, make_student, make_assignment_submission
):
    past = datetime.now(timezone.utc) - timedelta(minutes=1)
    assignment = await make_assignment(due_at=past, cutoff_at=None)
    absent_student = await make_student(section=assignment.section)
    draft_student = await make_student(section=assignment.section)
    draft = await make_assignment_submission(
        assignment=assignment,
        student=draft_student,
        status=SubmissionStatus.in_progress,
    )
    draft_text = "draft file not turned in " * 20
    db.add(
        AnswerAttachment(
            assignment_submission_id=draft.id,
            filename="draft.txt",
            content_type="text/plain",
            size_bytes=len(draft_text),
            content=draft_text.encode(),
            extracted_text=draft_text,
            extraction_status=ExtractionStatus.ok,
            word_count=len(draft_text.split()),
        )
    )
    await db.flush()

    await process_due_assignments(db)

    absent = await db.scalar(
        select(AssignmentSubmission).where(
            AssignmentSubmission.assignment_id == assignment.id,
            AssignmentSubmission.student_id == absent_student.id,
        )
    )
    assert absent is not None
    assert absent.status == SubmissionStatus.evaluated
    assert absent.raw_score == 0
    assert absent.total_score == 0
    assert draft.status == SubmissionStatus.in_progress
    assert draft.total_score is None

    evaluations = await db.scalars(
        select(Evaluation).where(
            Evaluation.assignment_submission_id == absent.id
        )
    )
    assert {evaluation.total_score for evaluation in evaluations} == {0}
    draft_evaluation = await db.scalar(
        select(Evaluation).where(
            Evaluation.assignment_submission_id == draft.id
        )
    )
    assert draft_evaluation is None

    res = await client.post(
        f"/api/assignments/submissions/{absent.id}/override",
        json={"total_score": 6, "override_reason": "Teacher reviewed the work"},
        headers=auth_headers(assignment.teacher),
    )
    assert res.status_code == 200
    assert res.json()["total_score"] == 6


async def test_upload_refused_after_turn_in(
    client, make_assignment, make_student, monkeypatch
):
    monkeypatch.setattr(
        ai_service, "evaluate_assignment_submission", lambda *a, **k: None
    )
    assignment = await make_assignment()
    student = await make_student(section=assignment.section)
    url = f"/api/assignments/{assignment.id}/document"
    await client.post(
        url, files={"file": ("essay.txt", _long_text())}, headers=auth_headers(student.user)
    )
    await client.post(
        f"/api/assignments/{assignment.id}/turn-in", headers=auth_headers(student.user)
    )
    res = await client.post(
        url, files={"file": ("again.txt", _long_text())}, headers=auth_headers(student.user)
    )
    assert res.status_code == 400


async def test_upload_refused_when_assignment_closed(
    client, make_assignment, make_student
):
    assignment = await make_assignment(status=AssignmentStatus.closed)
    student = await make_student(section=assignment.section)
    res = await client.post(
        f"/api/assignments/{assignment.id}/document",
        files={"file": ("essay.txt", _long_text())},
        headers=auth_headers(student.user),
    )
    assert res.status_code == 400


async def test_closing_leaves_drafts_ungraded(
    client, db, make_assignment, make_student
):
    assignment = await make_assignment()
    student = await make_student(section=assignment.section)
    await client.post(
        f"/api/assignments/{assignment.id}/document",
        files={"file": ("essay.txt", _long_text())},
        headers=auth_headers(student.user),
    )
    res = await client.post(
        f"/api/assignments/{assignment.id}/close",
        headers=auth_headers(assignment.teacher),
    )
    assert res.status_code == 200

    submission = await db.scalar(
        select(AssignmentSubmission).where(
            AssignmentSubmission.assignment_id == assignment.id
        )
    )
    await db.refresh(submission)
    assert submission.status == SubmissionStatus.in_progress
    assert submission.total_score is None


async def test_available_list_shows_draft_state(client, make_assignment, make_student):
    assignment = await make_assignment()
    student = await make_student(section=assignment.section)
    await client.post(
        f"/api/assignments/{assignment.id}/document",
        files={"file": ("essay.txt", _long_text())},
        headers=auth_headers(student.user),
    )
    res = await client.get(
        "/api/assignments/student/available", headers=auth_headers(student.user)
    )
    assert res.status_code == 200
    assert res.json()[0]["state"] == "draft"


async def test_evaluated_assignment_appears_in_student_results(
    client, db, make_assignment_submission, make_student
):
    submission = await make_assignment_submission(status=SubmissionStatus.evaluated)
    submission.total_score = 7.5
    await db.commit()

    res = await client.get(
        "/api/assignments/student/results",
        headers=auth_headers(submission.student.user),
    )
    assert res.status_code == 200
    row = next(r for r in res.json() if r["assignment_id"] == str(submission.assignment_id))
    assert row["status"] == "evaluated"
    assert row["total_score"] == 7.5
    assert row["assignment"]["title"]


async def test_unapproved_assignment_result_is_withheld_from_the_student(
    client, db, make_assignment_submission
):
    submission = await make_assignment_submission(status=SubmissionStatus.submitted)
    submission.total_score = None
    from models.models import Evaluation
    db.add(Evaluation(
        assignment_submission_id=submission.id,
        total_score=3.5,
        needs_review=False,
    ))
    await db.commit()

    res = await client.get(
        "/api/assignments/student/results",
        headers=auth_headers(submission.student.user),
    )
    assert res.status_code == 200
    row = next(r for r in res.json() if r["assignment_id"] == str(submission.assignment_id))
    assert row["status"] == "submitted"
    assert row["total_score"] is None


async def test_other_student_cannot_download_document(
    client, make_assignment_submission, make_student
):
    submission = await make_assignment_submission(with_document=True)
    intruder = await make_student()
    res = await client.get(
        f"/api/assignments/submissions/{submission.id}/document",
        headers=auth_headers(intruder.user),
    )
    assert res.status_code == 403


async def test_teacher_can_download_document(client, make_assignment_submission):
    submission = await make_assignment_submission(with_document=True)
    res = await client.get(
        f"/api/assignments/submissions/{submission.id}/document",
        headers=auth_headers(submission.assignment.teacher),
    )
    assert res.status_code == 200
