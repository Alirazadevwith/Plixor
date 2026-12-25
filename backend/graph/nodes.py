import uuid
from typing import Dict, Any
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from models.models import MCQOption, RubricCriterion
from graph.state import EvaluationState
from services.scoring import keyword_coverage
from schemas.ai_schemas import AIEvaluationCriterionScore
from services.llm_provider import Purpose, get_chat_model, invoke_structured
from langchain_core.runnables import RunnableConfig


async def router_node(state: EvaluationState, config: RunnableConfig):
    return state


async def mcq_exact_match_node(state: EvaluationState, config: RunnableConfig):
    db: AsyncSession = config["configurable"]["db"]
    qid = uuid.UUID(state["question_id"])

    result = await db.execute(select(MCQOption).where(MCQOption.question_id == qid))
    options = result.scalars().all()
    correct = next((opt for opt in options if opt.is_correct), None)

    student_choice = state["student_answer"]
    if correct and student_choice and student_choice.strip() == str(correct.id):
        return {
            "mcq_result": {
                "is_correct": True,
                "similarity_score": 1.0,
                "explanation": "Exact match: Selected correct option.",
            },
            "final_score": state["total_marks"],
        }

    return {
        "mcq_result": {
            "is_correct": False,
            "similarity_score": 0.0,
            "explanation": "Incorrect option.",
        },
        "final_score": 0.0,
    }


async def subjective_retrieval_node(state: EvaluationState, config: RunnableConfig):
    """Load the grading context for a subjective question.

    This used to query a Chroma collection that nothing ever wrote to, so it
    returned [] on every call and every prompt shipped an empty reference
    block. The model answer and the criteria are in Postgres; they are the
    reference material.
    """
    db: AsyncSession = config["configurable"]["db"]

    chunks = []
    if state.get("model_answer"):
        chunks.append({"type": "model_answer", "text": state["model_answer"]})

    supplied = state.get("criteria") or []
    if supplied:
        return {"retrieved_chunks": chunks, "criteria": supplied}

    qid = uuid.UUID(state["question_id"])
    result = await db.execute(select(RubricCriterion).where(RubricCriterion.question_id == qid))
    db_criteria = result.scalars().all()

    criteria = [
        {
            "id": str(c.id),
            "criterion_name": c.criterion_name,
            "description": c.description,
            "keywords": c.keywords,
            "marks": c.marks,
            "weight": c.weight,
        }
        for c in db_criteria
    ]

    return {"retrieved_chunks": chunks, "criteria": criteria}


def _number_submission_lines(text: str) -> str:
    return "\n".join(
        f"Line {index}: {line}" if line.strip() else f"Line {index}:"
        for index, line in enumerate(text.splitlines(), start=1)
    )


async def evaluate_criterion_node(state: Dict[str, Any], config: RunnableConfig):
    question_text = state["question_text"]
    student_answer = state["student_answer"] or ""
    student_document = state.get("student_document")
    criterion = state["criterion"]
    retrieved_chunks = state["retrieved_chunks"]

    similarity = keyword_coverage(student_answer, criterion["keywords"])

    # Grading, not generation: this call decides the student's marks.
    llm = get_chat_model(Purpose.grading)
    structured_llm = llm.with_structured_output(AIEvaluationCriterionScore)

    answer_for_prompt = student_answer
    if answer_for_prompt:
        answer_for_prompt = _number_submission_lines(answer_for_prompt)
    if not answer_for_prompt and student_document:
        filename = student_document.get("filename") or "submission"
        answer_for_prompt = f"[See attached document: {filename}]"

    prompt = (
        f"Evaluate the student's subjective answer based on this single rubric criterion. "
        f"Question: '{question_text}'\n"
        f"Student's Answer: '{answer_for_prompt}'\n"
        f"Criterion: '{criterion['criterion_name']}' - '{criterion['description']}'. "
        f"Associated Keywords: '{criterion['keywords']}'.\n"
        f"Maximum marks for this criterion: {criterion['marks']}.\n"
        f"Reference retrieved chunks: {retrieved_chunks}.\n"
        f"Feedback requirements: Keep the existing criterion-level summary, but add exact line-by-line mistakes. "
        f"For every missing or incorrect point, cite the relevant student line or section number, quote a short relevant fragment, "
        f"explain why it loses marks, and give one concrete correction. "
        f"Use this format: 'Line X: [issue] - [why] - [correction].' If there is no corresponding line, use 'Section: [issue] - [why] - [correction].'"
    )

    if not student_answer and student_document:
        from langchain_core.messages import HumanMessage

        message = HumanMessage(
            content=[
                {"type": "text", "text": prompt},
                {
                    "type": "media",
                    "mime_type": student_document["mime_type"],
                    "data": student_document["data"],
                },
            ]
        )
        response = await invoke_structured(structured_llm, [message])
    else:
        response = await invoke_structured(structured_llm, prompt)

    feedback = (response.feedback or "").strip()
    if not feedback:
        feedback = (
            f"No clear evidence was found for this criterion. "
            f"Review the answer and add the missing point described by: {criterion['description']}"
        )

    return {
        "criterion_scores": [
            {
                "criterion_id": criterion["id"],
                "score": response.score,
                "feedback": feedback,
                "similarity_score": similarity,
            }
        ]
    }


async def subjective_aggregate_node(state: EvaluationState, config: RunnableConfig):
    scores = state["criterion_scores"]
    total = sum(item["score"] for item in scores)
    feedback_msg = "; ".join(
        f"{item['criterion_id'][:8]}: {item['feedback']}" for item in scores
    )

    return {"final_score": total, "feedback": feedback_msg}
