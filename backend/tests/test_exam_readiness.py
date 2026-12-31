from datetime import datetime, timedelta, timezone

import pytest

import routers.exams as exams_router
from models.enums import ExamStatus, QuestionType
from schemas.ai_schemas import AIGeneratedQuestion, AIGeneratedRubricCriterion
from tests.conftest import auth_headers


def _payload(section, minutes, window):
    start = datetime.now(timezone.utc) + timedelta(days=1)
    return {
        "title": "Quiz",
        "subject": "Databases",
        "exam_type": "quiz",
        "section_id": str(section.id),
        "duration_minutes": minutes,
        "total_marks": 10,
        "start_time": start.isoformat(),
        "end_time": (start + timedelta(minutes=window)).isoformat(),
    }


@pytest.mark.asyncio
async def test_end_time_must_equal_start_plus_duration(client, make_teacher, make_section):
    teacher = await make_teacher()
    section = await make_section(teacher=teacher)
    headers = auth_headers(teacher)
    for window in (20, 40):
        res = await client.post("/api/exams", headers=headers, json=_payload(section, 30, window))
        assert res.status_code == 400
    res = await client.post("/api/exams", headers=headers, json=_payload(section, 30, 30))
    assert res.status_code == 201


@pytest.mark.asyncio
async def test_generated_subjective_questions_get_rubrics_and_order(
    client, make_exam, monkeypatch
):
    exam = await make_exam(status=ExamStatus.draft, total_marks=20)
    headers = auth_headers(exam.teacher)
    exam_id = exam.id

    async def fake_questions(**kwargs):
        return [
            AIGeneratedQuestion(
                question_type=QuestionType.subjective,
                question_text=f"Explain {n}",
                model_answer="Because.",
                marks=10,
                difficulty="medium",
                bloom_level="apply",
            )
            for n in (1, 2)
        ]

    async def fake_rubric(**kwargs):
        return [
            AIGeneratedRubricCriterion(
                criterion_name="Accuracy", description="Correct", keywords="a", marks=10, weight=1
            )
        ]

    monkeypatch.setattr(exams_router.ai_service, "generate_questions", fake_questions)
    monkeypatch.setattr(exams_router.ai_service, "generate_rubric", fake_rubric)

    before = await client.get(f"/api/exams/{exam_id}/readiness", headers=headers)
    assert before.json()["ready"] is False

    res = await client.post(
        f"/api/exams/{exam_id}/questions/generate-ai",
        headers=headers,
        json={
            "topic": "Indexes",
            "difficulty": "medium",
            "bloom_level": "apply",
            "num_questions": 2,
            "marks": 10,
            "question_type": "subjective",
        },
    )
    assert res.status_code == 200
    assert [q["order_index"] for q in res.json()] == [1, 2]
    assert all(q["rubrics"] for q in res.json())

    after = await client.get(f"/api/exams/{exam_id}/readiness", headers=headers)
    assert after.json() == {"ready": True, "problems": []}
