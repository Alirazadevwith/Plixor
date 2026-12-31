import re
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


def _format_criterion_feedback(
    feedback: str, score: float, maximum: float, description: str
) -> str:
    labels = {
        "strength": re.compile(r"What went well\s*:", re.IGNORECASE),
        "deduction": re.compile(r"Why marks were deducted\s*:", re.IGNORECASE),
        "improvement": re.compile(r"How to improve\s*:", re.IGNORECASE),
    }
    matches = sorted(
        (
            (match.start(), match.end(), section)
            for section, pattern in labels.items()
            if (match := pattern.search(feedback))
        ),
        key=lambda item: item[0],
    )
    sections = {"strength": "", "deduction": "", "improvement": ""}
    if matches:
        prefix = feedback[: matches[0][0]].strip()
        if prefix:
            sections["strength" if score > 0 else "deduction"] = prefix
        for index, (start, end, section) in enumerate(matches):
            section_end = matches[index + 1][0] if index + 1 < len(matches) else len(feedback)
            sections[section] = feedback[end:section_end].strip()
    elif feedback.strip():
        sections["deduction" if score < maximum else "strength"] = feedback.strip()

    if not sections["strength"]:
        sections["strength"] = (
            "The answer demonstrated some understanding of this criterion."
            if score > 0
            else "No clear evidence for this criterion was identified."
        )
    if not sections["deduction"]:
        sections["deduction"] = (
            "No marks were deducted for this criterion."
            if score >= maximum
            else f"The answer did not fully demonstrate this criterion: {description}"
        )
    if not sections["improvement"]:
        sections["improvement"] = (
            f"To meet this criterion, address: {description}"
        )

    return "\n\n".join(
        f"{label}: {sections[key]}"
        for key, label in (
            ("strength", "What went well"),
            ("deduction", "Why marks were deducted"),
            ("improvement", "How to improve"),
        )
    )


async def evaluate_criterion_node(state: Dict[str, Any], config: RunnableConfig):
    question_text = state["question_text"]
    student_answer = state["student_answer"] or ""
    student_documents = state.get("student_documents") or []
    if not student_documents and state.get("student_document"):
        student_documents = [state["student_document"]]
    criterion = state["criterion"]
    retrieved_chunks = state["retrieved_chunks"]

    similarity = keyword_coverage(student_answer, criterion["keywords"])

    # Grading, not generation: this call decides the student's marks.
    llm = get_chat_model(Purpose.grading)
    structured_llm = llm.with_structured_output(AIEvaluationCriterionScore)

    answer_for_prompt = student_answer
    if answer_for_prompt:
        answer_for_prompt = _number_submission_lines(answer_for_prompt)
    if not answer_for_prompt and student_documents:
        filenames = ", ".join(
            document.get("filename") or "submission"
            for document in student_documents
        )
        answer_for_prompt = f"[See attached documents: {filenames}]"

    prompt = (
        f"Evaluate the student's subjective answer based on this single rubric criterion. "
        f"Question: '{question_text}'\n"
        f"Student's Answer: '{answer_for_prompt}'\n"
        f"Criterion: '{criterion['criterion_name']}' - '{criterion['description']}'. "
        f"Associated Keywords: '{criterion['keywords']}'.\n"
        f"Maximum marks for this criterion: {criterion['marks']}.\n"
        f"Reference retrieved chunks: {retrieved_chunks}.\n"
        f"Feedback requirements: Write exactly three short paragraphs, using these exact labels in this order: "
        f"'What went well:', 'Why marks were deducted:', and 'How to improve:'. "
        f"Explain strengths and every missing or incorrect point; give a concrete correction. "
        f"Cite Line X or Section where relevant, and quote only a short relevant fragment. "
        f"Whenever marks are deducted, the 'Why marks were deducted:' paragraph must name, as 'Line X', "
        f"every line that is wrong, vague or incomplete; if a point is missing entirely, name the line "
        f"where it should have been covered. If no marks are deducted, name no line in that paragraph. "
        f"Never omit a label; if there is no deduction, say so explicitly."
    )

    if student_documents:
        from langchain_core.messages import HumanMessage

        content = [{"type": "text", "text": prompt}]
        content.extend(
            {
                    "type": "media",
                    "mime_type": document["mime_type"],
                    "data": document["data"],
            }
            for document in student_documents
        )
        message = HumanMessage(content=content)
        response = await invoke_structured(structured_llm, [message])
    else:
        response = await invoke_structured(structured_llm, prompt)

    feedback = _format_criterion_feedback(
        (response.feedback or "").strip(),
        float(response.score),
        float(criterion["marks"]),
        criterion["description"],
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
