import pytest
from fastapi import HTTPException

from models.enums import BloomLevel, Difficulty, QuestionType
from schemas.ai_schemas import (
    AIGeneratedMCQOption,
    AIGeneratedQuestion,
    AIGeneratedQuestionList,
)
from services import ai_service as ai_service_module
from services.llm_provider import NoProviderConfigured


class StructuredModel:
    def with_structured_output(self, _schema):
        return self


def generated_question(question_type):
    return AIGeneratedQuestion(
        question_type=question_type,
        question_text="What is the answer?",
        model_answer="The answer is 42." if question_type == QuestionType.subjective else None,
        marks=5,
        difficulty=Difficulty.medium,
        bloom_level=BloomLevel.apply,
        options=(
            [
                AIGeneratedMCQOption(option_text=f"Option {index}", is_correct=index == 1)
                for index in range(1, 5)
            ]
            if question_type == QuestionType.mcq
            else None
        ),
    )


@pytest.mark.asyncio
@pytest.mark.parametrize("question_type", list(QuestionType))
async def test_generation_requests_and_returns_the_selected_question_type(
    monkeypatch, question_type
):
    captured = {}
    result = AIGeneratedQuestionList(
        questions=[generated_question(question_type)]
    )

    monkeypatch.setattr(
        ai_service_module, "get_chat_model", lambda _purpose: StructuredModel()
    )

    async def invoke(_model, prompt):
        captured["prompt"] = prompt
        return result

    monkeypatch.setattr(ai_service_module, "invoke_structured", invoke)

    questions = await ai_service_module.ai_service.generate_questions(
        topic="Databases",
        difficulty="medium",
        bloom_level="apply",
        num_questions=1,
        marks=5,
        question_type=question_type,
    )

    assert questions == result.questions
    assert f"type '{question_type.value}'" in captured["prompt"]


@pytest.mark.asyncio
async def test_generation_rejects_questions_of_a_different_type(monkeypatch):
    monkeypatch.setattr(
        ai_service_module, "get_chat_model", lambda _purpose: StructuredModel()
    )

    async def invoke(_model, _prompt):
        return AIGeneratedQuestionList(
            questions=[generated_question(QuestionType.subjective)]
        )

    monkeypatch.setattr(ai_service_module, "invoke_structured", invoke)

    with pytest.raises(HTTPException) as exc_info:
        await ai_service_module.ai_service.generate_questions(
            topic="Databases",
            difficulty="medium",
            bloom_level="apply",
            num_questions=1,
            marks=5,
            question_type=QuestionType.mcq,
        )
    assert exc_info.value.status_code == 503


@pytest.mark.asyncio
async def test_generation_rejects_mcq_without_exactly_one_correct_option(monkeypatch):
    question = generated_question(QuestionType.mcq)
    question.options[0].is_correct = False
    monkeypatch.setattr(
        ai_service_module, "get_chat_model", lambda _purpose: StructuredModel()
    )

    async def invoke(_model, _prompt):
        return AIGeneratedQuestionList(questions=[question])

    monkeypatch.setattr(ai_service_module, "invoke_structured", invoke)

    with pytest.raises(HTTPException) as exc_info:
        await ai_service_module.ai_service.generate_questions(
            topic="Databases",
            difficulty="medium",
            bloom_level="apply",
            num_questions=1,
            marks=5,
            question_type=QuestionType.mcq,
        )
    assert exc_info.value.status_code == 503


@pytest.mark.asyncio
async def test_missing_provider_reports_question_generation_configuration(monkeypatch):
    def missing_provider(_purpose):
        raise NoProviderConfigured("grading configuration message")

    monkeypatch.setattr(ai_service_module, "get_chat_model", missing_provider)

    with pytest.raises(HTTPException) as exc_info:
        await ai_service_module.ai_service.generate_questions(
            topic="Databases",
            difficulty="medium",
            bloom_level="apply",
            num_questions=1,
            marks=5,
            question_type=QuestionType.mcq,
        )

    assert exc_info.value.status_code == 503
    assert exc_info.value.detail == (
        "AI question generation is not configured. Contact your administrator."
    )
