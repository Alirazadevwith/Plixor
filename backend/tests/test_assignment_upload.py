from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from sqlalchemy import func, select

from graph import nodes
from models.enums import AssignmentStatus, SubmissionStatus
from models.models import AnswerAttachment, AssignmentSubmission
from services.ai_service import ai_service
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


async def test_reupload_replaces_previous_document(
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
    assert count == 1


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


async def test_turn_in_after_due_flags_late(
    client, make_assignment, make_student, monkeypatch
):
    monkeypatch.setattr(
        ai_service, "evaluate_assignment_submission", lambda *a, **k: None
    )
    past = datetime.now(timezone.utc) - timedelta(days=1)
    assignment = await make_assignment(due_at=past, cutoff_at=None)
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


async def test_turn_in_after_cutoff_refused(client, make_assignment, make_student):
    past = datetime.now(timezone.utc) - timedelta(days=2)
    assignment = await make_assignment(due_at=past, cutoff_at=past)
    student = await make_student(section=assignment.section)
    await client.post(
        f"/api/assignments/{assignment.id}/document",
        files={"file": ("essay.txt", _long_text())},
        headers=auth_headers(student.user),
    )
    res = await client.post(
        f"/api/assignments/{assignment.id}/turn-in", headers=auth_headers(student.user)
    )
    assert res.status_code == 400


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
