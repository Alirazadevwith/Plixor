from pathlib import Path

from sqlalchemy import func, select

from models.enums import AssignmentStatus
from models.models import AnswerAttachment
from tests.conftest import auth_headers

FIXTURES = Path(__file__).parent / "fixtures"


def read_fixture(name):
    return (FIXTURES / name).read_bytes()


def _brief_bytes():
    return b"Task: explain photosynthesis in your own words. Use at least 300 words."


async def test_teacher_uploads_assignment_file(client, make_assignment):
    assignment = await make_assignment()
    res = await client.post(
        f"/api/assignments/{assignment.id}/brief",
        files={"file": ("worksheet.txt", _brief_bytes())},
        headers=auth_headers(assignment.teacher),
    )
    assert res.status_code == 201
    assert res.json()["filename"] == "worksheet.txt"


async def test_another_teacher_cannot_upload(client, make_assignment, make_teacher):
    assignment = await make_assignment()
    other = await make_teacher()
    res = await client.post(
        f"/api/assignments/{assignment.id}/brief",
        files={"file": ("worksheet.txt", _brief_bytes())},
        headers=auth_headers(other),
    )
    assert res.status_code == 403


async def test_student_cannot_upload_the_assignment_file(
    client, make_assignment, make_student
):
    assignment = await make_assignment()
    student = await make_student(section=assignment.section)
    res = await client.post(
        f"/api/assignments/{assignment.id}/brief",
        files={"file": ("worksheet.txt", _brief_bytes())},
        headers=auth_headers(student.user),
    )
    assert res.status_code == 403


async def test_student_in_section_can_download(client, make_assignment, make_student):
    assignment = await make_assignment()
    student = await make_student(section=assignment.section)
    await client.post(
        f"/api/assignments/{assignment.id}/brief",
        files={"file": ("worksheet.txt", _brief_bytes())},
        headers=auth_headers(assignment.teacher),
    )
    res = await client.get(
        f"/api/assignments/{assignment.id}/brief", headers=auth_headers(student.user)
    )
    assert res.status_code == 200
    assert res.content == _brief_bytes()


async def test_student_from_other_section_cannot_download(
    client, make_assignment, make_student
):
    assignment = await make_assignment()
    outsider = await make_student()
    await client.post(
        f"/api/assignments/{assignment.id}/brief",
        files={"file": ("worksheet.txt", _brief_bytes())},
        headers=auth_headers(assignment.teacher),
    )
    res = await client.get(
        f"/api/assignments/{assignment.id}/brief", headers=auth_headers(outsider.user)
    )
    assert res.status_code == 403


async def test_student_cannot_download_from_a_draft(
    client, make_assignment, make_student
):
    assignment = await make_assignment(status=AssignmentStatus.draft)
    student = await make_student(section=assignment.section)
    await client.post(
        f"/api/assignments/{assignment.id}/brief",
        files={"file": ("worksheet.txt", _brief_bytes())},
        headers=auth_headers(assignment.teacher),
    )
    res = await client.get(
        f"/api/assignments/{assignment.id}/brief", headers=auth_headers(student.user)
    )
    assert res.status_code == 403


async def test_scanned_pdf_is_accepted_as_a_handout(client, make_assignment):
    assignment = await make_assignment()
    res = await client.post(
        f"/api/assignments/{assignment.id}/brief",
        files={"file": ("scan.pdf", read_fixture("image_only.pdf"))},
        headers=auth_headers(assignment.teacher),
    )
    assert res.status_code == 201


async def test_encrypted_file_is_refused(client, make_assignment):
    assignment = await make_assignment()
    res = await client.post(
        f"/api/assignments/{assignment.id}/brief",
        files={"file": ("locked.pdf", read_fixture("encrypted.pdf"))},
        headers=auth_headers(assignment.teacher),
    )
    assert res.status_code == 400
    assert "password" in res.json()["detail"].lower()


async def test_corrupt_file_is_refused(client, make_assignment):
    assignment = await make_assignment()
    res = await client.post(
        f"/api/assignments/{assignment.id}/brief",
        files={"file": ("broken.pdf", b"%PDF-1.4\n" + b"\x00" * 500)},
        headers=auth_headers(assignment.teacher),
    )
    assert res.status_code == 400


async def test_wrong_type_is_refused(client, make_assignment):
    assignment = await make_assignment()
    res = await client.post(
        f"/api/assignments/{assignment.id}/brief",
        files={"file": ("fake.pdf", read_fixture("actually_a_png.pdf"))},
        headers=auth_headers(assignment.teacher),
    )
    assert res.status_code == 400


async def test_reupload_replaces_the_file(db, client, make_assignment):
    assignment = await make_assignment()
    for name in ("first.txt", "second.txt"):
        res = await client.post(
            f"/api/assignments/{assignment.id}/brief",
            files={"file": (name, _brief_bytes())},
            headers=auth_headers(assignment.teacher),
        )
        assert res.status_code == 201

    count = await db.scalar(
        select(func.count(AnswerAttachment.id)).where(
            AnswerAttachment.assignment_id == assignment.id
        )
    )
    assert count == 1


async def test_file_appears_on_the_assignment(client, make_assignment, make_student):
    assignment = await make_assignment()
    student = await make_student(section=assignment.section)
    await client.post(
        f"/api/assignments/{assignment.id}/brief",
        files={"file": ("worksheet.txt", _brief_bytes())},
        headers=auth_headers(assignment.teacher),
    )
    res = await client.get(
        f"/api/assignments/{assignment.id}", headers=auth_headers(student.user)
    )
    assert res.status_code == 200
    assert res.json()["brief"]["filename"] == "worksheet.txt"


async def test_teacher_can_delete_the_file(client, make_assignment):
    assignment = await make_assignment()
    await client.post(
        f"/api/assignments/{assignment.id}/brief",
        files={"file": ("worksheet.txt", _brief_bytes())},
        headers=auth_headers(assignment.teacher),
    )
    res = await client.delete(
        f"/api/assignments/{assignment.id}/brief",
        headers=auth_headers(assignment.teacher),
    )
    assert res.status_code == 204

    missing = await client.get(
        f"/api/assignments/{assignment.id}/brief",
        headers=auth_headers(assignment.teacher),
    )
    assert missing.status_code == 404


async def test_attachment_rejects_two_parents(db, make_assignment, make_assignment_submission):
    import pytest
    from sqlalchemy.exc import IntegrityError

    assignment = await make_assignment()
    submission = await make_assignment_submission(assignment=assignment)
    db.add(
        AnswerAttachment(
            assignment_id=assignment.id,
            assignment_submission_id=submission.id,
            filename="x.txt",
            content_type="text/plain",
            size_bytes=3,
            content=b"abc",
            extraction_status="ok",
            word_count=1,
        )
    )
    with pytest.raises(IntegrityError):
        await db.flush()
