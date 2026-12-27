import pytest

from models.enums import QuestionType
from tests.conftest import auth_headers


async def test_edit_question_and_rubric_preserves_criterion_ids(
    client, make_teacher, make_exam, make_question
):
    teacher = await make_teacher()
    exam = await make_exam(teacher=teacher)
    question = await make_question(exam=exam, question_type=QuestionType.subjective)
    rubric = question.rubrics[0]

    response = await client.patch(
        f"/api/exams/{exam.id}/questions/{question.id}",
        headers=auth_headers(teacher),
        json={
            "question_text": "Explain the process in detail.",
            "model_answer": "Updated reference answer.",
            "marks": 12,
            "rubrics": [
                {
                    "id": str(rubric.id),
                    "criterion_name": "Scientific accuracy",
                    "description": "Explain the key scientific concepts.",
                    "keywords": "photosynthesis, glucose, chlorophyll",
                    "marks": 7,
                },
                {
                    "id": str(question.rubrics[1].id),
                    "criterion_name": question.rubrics[1].criterion_name,
                    "description": question.rubrics[1].description,
                    "keywords": question.rubrics[1].keywords,
                    "marks": 5,
                },
            ],
        },
    )

    assert response.status_code == 200
    result = response.json()
    assert result["question_text"] == "Explain the process in detail."
    assert result["model_answer"] == "Updated reference answer."
    assert result["marks"] == 12
    edited_rubric = next(item for item in result["rubrics"] if item["id"] == str(rubric.id))
    assert edited_rubric["criterion_name"] == "Scientific accuracy"
    assert edited_rubric["marks"] == 7
    assert sum(item["weight"] for item in result["rubrics"]) == pytest.approx(1)
