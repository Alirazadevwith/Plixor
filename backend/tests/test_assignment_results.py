import pytest
from sqlalchemy import func, select

from graph import nodes
from models.enums import SubmissionStatus
from models.models import AssignmentSubmission, CriterionScore, Evaluation, RubricCriterion
from services.ai_service import ai_service
from tests.conftest import auth_headers
from tests.test_grading_graph import _StubLLM


@pytest.fixture(autouse=True)
def stub_llm(monkeypatch):
    monkeypatch.setattr(nodes, "get_chat_model", lambda *a, **k: _StubLLM())


async def test_roster_lists_every_student_including_not_started(
    client, make_assignment, make_student
):
    assignment = await make_assignment()
    await make_student(section=assignment.section)
    await make_student(section=assignment.section)
    res = await client.get(
        f"/api/assignments/{assignment.id}/submissions",
        headers=auth_headers(assignment.teacher),
    )
    assert res.status_code == 200
    rows = res.json()
    assert len(rows) == 2
    assert {row["state"] for row in rows} == {"not_started"}


async def test_roster_distinguishes_draft_from_submitted(
    client, make_assignment, make_assignment_submission, make_student
):
    assignment = await make_assignment()
    await make_assignment_submission(
        assignment=assignment,
        student=await make_student(section=assignment.section),
        status=SubmissionStatus.in_progress,
        with_document=True,
    )
    await make_assignment_submission(
        assignment=assignment,
        student=await make_student(section=assignment.section),
        status=SubmissionStatus.submitted,
        with_document=True,
    )
    res = await client.get(
        f"/api/assignments/{assignment.id}/submissions",
        headers=auth_headers(assignment.teacher),
    )
    assert sorted(row["state"] for row in res.json()) == ["draft", "submitted"]


async def test_assignment_evaluation_returns_line_level_feedback(
    client, db, make_assignment_submission, make_student
):
    submission = await make_assignment_submission(
        status=SubmissionStatus.evaluated, with_document=True
    )
    criterion = RubricCriterion(
        assignment_id=submission.assignment_id,
        criterion_name="Core point",
        description="Covers the core point.",
        keywords="core",
        marks=5.0,
        weight=1.0,
    )
    db.add(criterion)
    await db.flush()
    evaluation = Evaluation(
        assignment_submission_id=submission.id,
        total_score=3.0,
        needs_review=False,
    )
    db.add(evaluation)
    await db.flush()
    db.add(CriterionScore(
        evaluation_id=evaluation.id,
        criterion_id=criterion.id,
        score=3.0,
        feedback="Line 2 is missing the core point; add a short definition.",
        similarity_score=0.7,
    ))
    await db.commit()

    res = await client.get(
        f"/api/assignments/submissions/{submission.id}/evaluation",
        headers=auth_headers(submission.assignment.teacher),
    )
    assert res.status_code == 200
    assert res.json()["criterion_scores"][0]["feedback"].startswith("Line 2")


async def test_roster_hidden_from_other_teacher(client, make_assignment, make_teacher):
    assignment = await make_assignment()
    other = await make_teacher()
    res = await client.get(
        f"/api/assignments/{assignment.id}/submissions", headers=auth_headers(other)
    )
    assert res.status_code == 403


async def test_override_sets_score_and_marks_overridden(
    client, db, make_assignment_submission
):
    submission = await make_assignment_submission(
        status=SubmissionStatus.submitted, with_document=True
    )
    await ai_service.evaluate_assignment_submission(submission.id, db)

    res = await client.post(
        f"/api/assignments/submissions/{submission.id}/override",
        json={"total_score": 9.5, "override_reason": "Marked by hand"},
        headers=auth_headers(submission.assignment.teacher),
    )
    assert res.status_code == 200
    assert res.json()["total_score"] == 9.5

    evaluation = await db.scalar(
        select(Evaluation).where(Evaluation.assignment_submission_id == submission.id)
    )
    await db.refresh(evaluation)
    assert evaluation.is_overridden is True
    assert evaluation.override_reason == "Marked by hand"


async def test_student_cannot_override(client, db, make_assignment_submission):
    submission = await make_assignment_submission(
        status=SubmissionStatus.submitted, with_document=True
    )
    await ai_service.evaluate_assignment_submission(submission.id, db)
    res = await client.post(
        f"/api/assignments/submissions/{submission.id}/override",
        json={"total_score": 10.0, "override_reason": "mine"},
        headers=auth_headers(submission.student.user),
    )
    assert res.status_code == 403


async def test_regrade_allows_evaluated_submission(
    client, db, make_assignment_submission
):
    submission = await make_assignment_submission(
        status=SubmissionStatus.submitted, with_document=True
    )
    await ai_service.evaluate_assignment_submission(submission.id, db)
    res = await client.post(
        f"/api/assignments/submissions/{submission.id}/regrade",
        headers=auth_headers(submission.assignment.teacher),
    )
    assert res.status_code == 200


async def test_regrade_refuses_draft(client, make_assignment_submission):
    submission = await make_assignment_submission(
        status=SubmissionStatus.in_progress, with_document=True
    )
    res = await client.post(
        f"/api/assignments/submissions/{submission.id}/regrade",
        headers=auth_headers(submission.assignment.teacher),
    )
    assert res.status_code == 400


async def test_student_cannot_regrade(client, make_assignment_submission):
    submission = await make_assignment_submission(
        status=SubmissionStatus.submitted, with_document=True
    )
    res = await client.post(
        f"/api/assignments/submissions/{submission.id}/regrade",
        headers=auth_headers(submission.student.user),
    )
    assert res.status_code == 403


async def test_regrade_all_reschedules_every_gradeable_submission(
    client, db, make_assignment, make_assignment_submission, make_student, monkeypatch
):
    calls = []

    async def record(sid, db=None):
        calls.append(sid)

    monkeypatch.setattr(ai_service, "evaluate_assignment_submission", record)

    assignment = await make_assignment()
    await make_assignment_submission(
        assignment=assignment,
        student=await make_student(section=assignment.section),
        status=SubmissionStatus.submitted,
        with_document=True,
    )
    await make_assignment_submission(
        assignment=assignment,
        student=await make_student(section=assignment.section),
        status=SubmissionStatus.grading_failed,
        with_document=True,
    )
    await make_assignment_submission(
        assignment=assignment,
        student=await make_student(section=assignment.section),
        status=SubmissionStatus.in_progress,
        with_document=True,
    )

    res = await client.post(
        f"/api/assignments/{assignment.id}/regrade-all",
        headers=auth_headers(assignment.teacher),
    )
    assert res.status_code == 200
    assert res.json()["scheduled"] == 2
    assert len(calls) == 2


async def test_submission_detail_includes_document(client, db, make_assignment_submission):
    submission = await make_assignment_submission(
        status=SubmissionStatus.submitted, with_document=True
    )
    res = await client.get(
        f"/api/assignments/submissions/{submission.id}",
        headers=auth_headers(submission.student.user),
    )
    assert res.status_code == 200
    assert res.json()["document"]["word_count"] > 0
