from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select

from models.enums import AssignmentStatus, SubmissionStatus
from models.models import Assignment, CriterionScore, Evaluation, RubricCriterion
from schemas.ai_schemas import AIGeneratedRubricCriterion
from services import ai_service
from tests.conftest import auth_headers


def _payload(section_id, **kw):
    now = datetime.now(timezone.utc)
    body = {
        "title": "Essay 1",
        "instructions": "Explain photosynthesis.",
        "model_answer": "Plants convert light into glucose.",
        "total_marks": 10.0,
        "section_id": str(section_id),
        "due_at": (now + timedelta(days=7)).isoformat(),
        "cutoff_at": None,
    }
    body.update(kw)
    return body


async def test_teacher_creates_assignment_as_active(client, make_section, make_teacher):
    teacher = await make_teacher()
    section = await make_section(teacher=teacher)
    res = await client.post(
        "/api/assignments",
        json=_payload(section.id),
        headers=auth_headers(teacher),
    )
    assert res.status_code == 201
    assert res.json()["status"] == "active"


async def test_cutoff_before_due_is_rejected(client, make_section, make_teacher):
    teacher = await make_teacher()
    section = await make_section(teacher=teacher)
    now = datetime.now(timezone.utc)
    res = await client.post(
        "/api/assignments",
        json=_payload(
            section.id,
            due_at=(now + timedelta(days=7)).isoformat(),
            cutoff_at=(now + timedelta(days=1)).isoformat(),
        ),
        headers=auth_headers(teacher),
    )
    assert res.status_code == 422


async def test_cannot_create_in_another_teachers_section(client, make_section, make_teacher):
    section = await make_section(teacher=await make_teacher())
    other = await make_teacher()
    res = await client.post(
        "/api/assignments", json=_payload(section.id), headers=auth_headers(other)
    )
    assert res.status_code == 403


async def test_teacher_cannot_read_another_teachers_assignment(
    client, make_assignment, make_teacher
):
    assignment = await make_assignment()
    other = await make_teacher()
    res = await client.get(
        f"/api/assignments/{assignment.id}", headers=auth_headers(other)
    )
    assert res.status_code == 403


async def test_student_does_not_see_keywords_or_model_answer(
    client, make_assignment, make_student
):
    assignment = await make_assignment()
    student = await make_student(section=assignment.section)
    res = await client.get(
        f"/api/assignments/{assignment.id}", headers=auth_headers(student.user)
    )
    assert res.status_code == 200
    body = res.json()
    assert body["model_answer"] is None
    assert body["criteria"]
    assert all(c["keywords"] == "" for c in body["criteria"])


async def test_generate_rubric_uses_uploaded_brief_without_model_answer(
    client, make_assignment, monkeypatch
):
    assignment = await make_assignment(model_answer=None, criteria=[])
    captured = {}

    async def fake_generate_rubric(**kwargs):
        captured.update(kwargs)
        return [
            AIGeneratedRubricCriterion(
                criterion_name="Core explanation",
                description="Explains the topic clearly.",
                keywords="topic, explanation",
                marks=10.0,
                weight=1.0,
            )
        ]

    monkeypatch.setattr(ai_service.ai_service, "generate_rubric", fake_generate_rubric)

    await client.post(
        f"/api/assignments/{assignment.id}/brief",
        files={"file": ("worksheet.txt", b"Explain photosynthesis using light and glucose.")},
        headers=auth_headers(assignment.teacher),
    )
    res = await client.post(
        f"/api/assignments/{assignment.id}/generate-rubric",
        headers=auth_headers(assignment.teacher),
    )

    assert res.status_code == 200
    assert captured["model_answer"] == "Explain photosynthesis using light and glucose."
    assert len(res.json()["criteria"]) == 1


async def test_publish_refused_without_criteria(client, make_assignment):
    assignment = await make_assignment(status=AssignmentStatus.draft, criteria=[])
    res = await client.post(
        f"/api/assignments/{assignment.id}/publish",
        headers=auth_headers(assignment.teacher),
    )
    assert res.status_code == 400


async def test_publish_warns_when_criteria_total_differs(client, make_assignment):
    assignment = await make_assignment(
        status=AssignmentStatus.draft, total_marks=100.0, criteria_marks=[30.0, 30.0]
    )
    res = await client.post(
        f"/api/assignments/{assignment.id}/publish",
        headers=auth_headers(assignment.teacher),
    )
    assert res.status_code == 200
    assert res.json()["status"] == "active"
    assert res.json()["warnings"]


async def test_publish_without_warnings_when_marks_match(client, make_assignment):
    assignment = await make_assignment(status=AssignmentStatus.draft, total_marks=10.0)
    res = await client.post(
        f"/api/assignments/{assignment.id}/publish",
        headers=auth_headers(assignment.teacher),
    )
    assert res.status_code == 200
    assert res.json()["warnings"] == []


async def test_instructions_locked_once_active(client, make_assignment):
    assignment = await make_assignment(status=AssignmentStatus.active)
    body = _payload(assignment.section_id, instructions="A completely different task.")
    res = await client.put(
        f"/api/assignments/{assignment.id}",
        json=body,
        headers=auth_headers(assignment.teacher),
    )
    assert res.status_code == 400


async def test_due_date_still_editable_once_active(client, make_assignment):
    assignment = await make_assignment(status=AssignmentStatus.active, total_marks=10.0)
    later = datetime.now(timezone.utc) + timedelta(days=30)
    body = _payload(
        assignment.section_id,
        instructions=assignment.instructions,
        total_marks=10.0,
        due_at=later.isoformat(),
    )
    res = await client.put(
        f"/api/assignments/{assignment.id}",
        json=body,
        headers=auth_headers(assignment.teacher),
    )
    assert res.status_code == 200


async def test_extending_closed_assignment_reopens_it(client, make_assignment):
    past = datetime.now(timezone.utc) - timedelta(days=1)
    assignment = await make_assignment(status=AssignmentStatus.closed, due_at=past)
    later = datetime.now(timezone.utc) + timedelta(days=7)
    body = _payload(
        assignment.section_id,
        instructions=assignment.instructions,
        total_marks=assignment.total_marks,
        due_at=later.isoformat(),
    )

    res = await client.put(
        f"/api/assignments/{assignment.id}",
        json=body,
        headers=auth_headers(assignment.teacher),
    )

    assert res.status_code == 200
    assert res.json()["status"] == "active"


async def test_replacing_rubric_refused_after_grading(
    client, db, make_assignment, make_assignment_submission
):
    assignment = await make_assignment()
    await make_assignment_submission(
        assignment=assignment, status=SubmissionStatus.evaluated
    )
    res = await client.put(
        f"/api/assignments/{assignment.id}/criteria",
        json={"criteria": []},
        headers=auth_headers(assignment.teacher),
    )
    assert res.status_code == 400


async def test_replacing_rubric_allowed_before_grading(client, db, make_assignment):
    assignment = await make_assignment()
    res = await client.put(
        f"/api/assignments/{assignment.id}/criteria",
        json={
            "criteria": [
                {
                    "criterion_name": "Clarity",
                    "description": "Clear writing",
                    "keywords": "clear,structure",
                    "marks": 10.0,
                    "weight": 1.0,
                }
            ]
        },
        headers=auth_headers(assignment.teacher),
    )
    assert res.status_code == 200
    assert len(res.json()["criteria"]) == 1


async def test_text_only_criterion_edit_allowed_after_grading(
    client, db, make_assignment, make_assignment_submission
):
    assignment = await make_assignment()
    submission = await make_assignment_submission(
        assignment=assignment, status=SubmissionStatus.evaluated
    )
    criterion_id = assignment.criteria[0].id
    evaluation = Evaluation(assignment_submission_id=submission.id, total_score=5.0)
    db.add(evaluation)
    await db.flush()
    db.add(
        CriterionScore(
            evaluation_id=evaluation.id,
            criterion_id=criterion_id,
            score=5.0,
            feedback="good",
            similarity_score=1.0,
        )
    )
    await db.flush()

    res = await client.patch(
        f"/api/assignments/{assignment.id}/criteria",
        json={"edits": [{"id": str(criterion_id), "criterion_name": "Clarity"}]},
        headers=auth_headers(assignment.teacher),
    )
    assert res.status_code == 200

    surviving = await db.scalar(
        select(func.count(CriterionScore.id)).where(
            CriterionScore.criterion_id == criterion_id
        )
    )
    assert surviving == 1
    renamed = await db.scalar(
        select(RubricCriterion.criterion_name).where(RubricCriterion.id == criterion_id)
    )
    assert renamed == "Clarity"


async def test_close_blocks_further_work(client, make_assignment):
    assignment = await make_assignment(status=AssignmentStatus.active)
    res = await client.post(
        f"/api/assignments/{assignment.id}/close",
        headers=auth_headers(assignment.teacher),
    )
    assert res.status_code == 200
    assert res.json()["status"] == "closed"


async def test_list_only_returns_own_assignments(client, make_assignment, make_teacher):
    owned = await make_assignment()
    await make_assignment()
    res = await client.get("/api/assignments", headers=auth_headers(owned.teacher))
    assert res.status_code == 200
    assert [a["id"] for a in res.json()] == [str(owned.id)]
