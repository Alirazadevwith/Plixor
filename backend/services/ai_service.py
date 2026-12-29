import logging
import uuid
from typing import List
from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from core.database import AsyncSessionLocal
from core.messages import Messages
from models.models import (
    AnswerAttachment,
    Assignment,
    AssignmentSubmission,
    CriterionScore,
    Evaluation,
    MCQResult,
    Question,
    StudentAnswer,
    Submission,
)
from models.enums import ExtractionStatus, QuestionType, SubmissionStatus
from services.answer_resolution import (
    GRADEABLE_STATUSES,
    resolve_assignment_answer,
    resolve_effective_answer,
)
from services.document_service import DIRECT_MODEL_MIME_TYPES
from schemas.ai_schemas import (
    AIGeneratedQuestion,
    AIGeneratedQuestionList,
    AIGeneratedRubricCriterion,
    AIGeneratedRubrics,
    AIGeneratedFlashcardList,
)
from services.grading_queue import grading_queue
from services.llm_provider import (
    invoke_structured,
    NoProviderConfigured,
    Purpose,
    explain_provider_error,
    get_chat_model,
    active_provider,
)

logger = logging.getLogger(__name__)


def normalise_mark(raw: float, criteria_total: float, total_marks: float) -> float:
    if criteria_total <= 0:
        return 0.0
    if abs(criteria_total - total_marks) <= 0.01:
        return raw
    return raw / criteria_total * total_marks


class AIService:
    async def generate_flashcards(self, source_text: str, num_cards: int = 12):
        try:
            llm = get_chat_model(Purpose.generation)
        except NoProviderConfigured as e:
            raise HTTPException(status_code=503, detail=str(e))

        structured_llm = llm.with_structured_output(AIGeneratedFlashcardList)
        prompt = (
            f"Create exactly {num_cards} conceptual flashcards from the study material below. "
            "Focus on key definitions, relationships, processes, causes, effects, and examples. "
            "Do not invent facts outside the material. Keep each question focused and each answer concise.\n\n"
            f"STUDY MATERIAL:\n{source_text[:20000]}"
        )
        try:
            response = await invoke_structured(structured_llm, prompt)
            return response.cards
        except NoProviderConfigured as e:
            raise HTTPException(status_code=503, detail=str(e))
        except Exception as e:
            raise HTTPException(status_code=503, detail=self._explain(e, Purpose.generation))

    async def generate_questions(
        self,
        topic: str,
        difficulty: str,
        bloom_level: str,
        num_questions: int,
        marks: float,
        question_type: QuestionType = QuestionType.mcq,
    ) -> List[AIGeneratedQuestion]:
        try:
            llm = get_chat_model(Purpose.generation)
        except NoProviderConfigured as e:
            raise HTTPException(
                status_code=503, detail=Messages.GENERATION_NOT_CONFIGURED
            ) from e
        structured_llm = llm.with_structured_output(AIGeneratedQuestionList)

        prompt = (
            f"Generate {num_questions} unique examination questions on the topic '{topic}'. "
            f"Difficulty level must be '{difficulty}' and Bloom's Taxonomy level must be '{bloom_level}'. "
            f"Each question should be allocated exactly {marks} marks. "
            f"Every question must be of type '{question_type.value}'; do not generate any other type. "
            "For mcq questions, provide exactly 4 options with exactly one correct option. "
            "For subjective questions, provide a complete model_answer."
        )

        try:
            response = await invoke_structured(structured_llm, prompt)
            if len(response.questions) != num_questions:
                logger.warning(
                    "Question generation returned %s questions; expected %s",
                    len(response.questions),
                    num_questions,
                )
                raise HTTPException(
                    status_code=503, detail=Messages.GENERATION_UNAVAILABLE
                )

            for index, question in enumerate(response.questions, start=1):
                if question.question_type != question_type:
                    logger.warning(
                        "Generated question %s had type %s; expected %s",
                        index,
                        question.question_type.value,
                        question_type.value,
                    )
                    raise HTTPException(
                        status_code=503, detail=Messages.GENERATION_UNAVAILABLE
                    )
                if question_type == QuestionType.mcq and (
                    question.options is None
                    or len(question.options) != 4
                    or sum(option.is_correct for option in question.options) != 1
                ):
                    logger.warning(
                        "Generated MCQ question %s did not contain four options and one correct answer",
                        index,
                    )
                    raise HTTPException(
                        status_code=503, detail=Messages.GENERATION_UNAVAILABLE
                    )
                if question_type == QuestionType.subjective and not (
                    question.model_answer and question.model_answer.strip()
                ):
                    logger.warning(
                        "Generated subjective question %s did not contain a model answer",
                        index,
                    )
                    raise HTTPException(
                        status_code=503, detail=Messages.GENERATION_UNAVAILABLE
                    )
            return response.questions
        except HTTPException:
            raise
        except NoProviderConfigured as e:
            raise HTTPException(
                status_code=503, detail=Messages.GENERATION_NOT_CONFIGURED
            ) from e
        except Exception as e:
            raise HTTPException(status_code=503, detail=self._explain(e, Purpose.generation))

    async def generate_rubric(
        self, question_text: str, model_answer: str, marks: float
    ) -> List[AIGeneratedRubricCriterion]:
        try:
            llm = get_chat_model(Purpose.generation)
        except NoProviderConfigured as e:
            raise HTTPException(status_code=503, detail=str(e))
        structured_llm = llm.with_structured_output(AIGeneratedRubrics)

        prompt = (
            f"Create a grading rubric with exactly 3 criteria for the subjective question: '{question_text}'. "
            f"The model answer is: '{model_answer}'. "
            f"The total marks for the question are {marks}. "
            f"Split the marks across the criteria such that the sum of their marks equals {marks}. "
            f"Provide a comma-separated list of critical keywords for each criterion."
        )

        try:
            response = await invoke_structured(structured_llm, prompt)
            return response.criteria
        except NoProviderConfigured as e:
            raise HTTPException(status_code=503, detail=str(e))
        except Exception as e:
            raise HTTPException(status_code=503, detail=self._explain(e, Purpose.generation))

    @staticmethod
    def _explain(exc: Exception, purpose: Purpose) -> str:
        from core.config import settings

        try:
            provider = active_provider()
        except ValueError:
            logger.exception("AI provider is misconfigured")
            return (
                Messages.GENERATION_UNAVAILABLE
                if purpose == Purpose.generation
                else Messages.GRADING_UNAVAILABLE
            )
        if provider is None:
            return str(exc)
        return explain_provider_error(exc, provider, purpose)

    async def evaluate_submission(self, submission_id: uuid.UUID, db: AsyncSession = None):
        if db is None:
            async def work():
                async with AsyncSessionLocal() as own_db:
                    await self._evaluate_guarded(submission_id, own_db)

            await grading_queue.run(submission_id, work)
            return
        await self._evaluate_guarded(submission_id, db)

    async def _evaluate_guarded(self, submission_id: uuid.UUID, db: AsyncSession):
        """Run grading; on failure record it where someone will see it.

        A provider outage used to be swallowed into a print, leaving the
        submission at `submitted` with no score, nothing shown to the student
        or teacher, and the only trace in container stdout.
        """
        try:
            await self._do_evaluate(submission_id, db)
            from services.exam_lifecycle import refresh_exam_evaluation_status

            submission = await db.scalar(
                select(Submission).where(Submission.id == submission_id)
            )
            if submission:
                await refresh_exam_evaluation_status(db, submission.exam_id)
            await db.commit()
        except Exception as exc:
            logger.exception("Grading failed for submission %s", submission_id)
            await db.rollback()
            # A separate session, because the one above is now in a failed
            # transaction and -- when the caller supplied it -- is not ours to
            # drive. The partial grading rolls back; the status must persist.
            await self._mark_grading_failed(
                submission_id, self._explain(exc, Purpose.grading)
            )

    async def _mark_grading_failed(self, submission_id: uuid.UUID, reason: str = ""):
        try:
            async with AsyncSessionLocal() as db:
                submission = await db.scalar(
                    select(Submission).where(Submission.id == submission_id)
                )
                if submission and submission.status != SubmissionStatus.evaluated:
                    submission.status = SubmissionStatus.grading_failed
                    submission.total_score = None
                    db.add(submission)
                    # The reason belongs where the teacher looks, not only in
                    # container stdout.
                    if reason:
                        db.add(
                            Evaluation(
                                submission_id=submission_id,
                                total_score=0.0,
                                needs_review=True,
                                review_reason=reason[:2000],
                            )
                        )
                    await db.commit()
        except Exception:
            logger.exception(
                "Could not record grading failure for submission %s", submission_id
            )

    async def _do_evaluate(self, submission_id: uuid.UUID, db: AsyncSession):
        sub_result = await db.execute(
            select(Submission)
            .where(Submission.id == submission_id)
            .with_for_update()
        )
        submission = sub_result.scalar_one_or_none()
        if not submission:
            return

        # Idempotent: a retry, a double submit, or a background task that runs
        # twice must not create a second Evaluation or restate the score.
        if submission.status == SubmissionStatus.evaluated:
            return

        if submission.status == SubmissionStatus.grading_failed:
            # Not terminal: a transient outage has to be retryable. The marker
            # Evaluation recording why it failed would otherwise trip the
            # existence check below and block the retry forever.
            stale = await db.execute(
                select(Evaluation).where(Evaluation.submission_id == submission_id)
            )
            for row in stale.scalars().all():
                await db.delete(row)
            await db.flush()
        else:
            existing = await db.execute(
                select(Evaluation.id)
                .where(Evaluation.submission_id == submission_id)
                .limit(1)
            )
            if existing.scalar_one_or_none() is not None:
                return

        q_result = await db.execute(
            select(Question).where(Question.exam_id == submission.exam_id)
        )
        questions = q_result.scalars().all()

        ans_result = await db.execute(
            select(StudentAnswer)
            .where(StudentAnswer.submission_id == submission_id)
            .options(selectinload(StudentAnswer.attachment))
        )
        answers = {ans.question_id: ans for ans in ans_result.scalars().all()}

        from graph.graph import workflow

        total_score = 0.0
        review_notes: list[str] = []
        eval_id = uuid.uuid4()
        evaluation = Evaluation(
            id=eval_id,
            submission_id=submission_id,
            total_score=0.0,
        )
        db.add(evaluation)
        await db.flush()

        for question in questions:
            answer = answers.get(question.id)
            is_mcq = question.question_type == QuestionType.mcq

            if is_mcq:
                # An MCQ is graded on the option the student picked. Typed text
                # or an uploaded document must never displace it -- exact match
                # would compare prose against an option UUID and void a correct
                # answer.
                selected_opt = answer.selected_option_id if answer else None
                student_answer = str(selected_opt) if selected_opt else ""
            else:
                # An uploaded document is the answer for a subjective question;
                # see services.answer_resolution for the precedence rules.
                student_answer = resolve_effective_answer(answer)
                if (
                    answer is not None
                    and answer.attachment is not None
                    and answer.attachment.extraction_status == ExtractionStatus.low_quality
                ):
                    review_notes.append(
                        f"Question {question.order_index}'s attachment extracted at low "
                        "quality and should be checked against the original file."
                    )

            inputs = {
                "request_type": "evaluate_mcq" if is_mcq else "evaluate_subjective",
                "submission_id": str(submission_id),
                "question_id": str(question.id),
                "student_answer": student_answer,
                "question_text": question.question_text,
                "model_answer": question.model_answer or "",
                "total_marks": question.marks,
                "criteria": [],
                "criterion_scores": [],
                "mcq_result": None,
                "feedback": "",
                "final_score": 0.0,
                "error": "",
            }

            result = await workflow.ainvoke(
                inputs,
                config={"configurable": {"db": db, "evaluation_id": eval_id}},
            )

            total_score += result.get("final_score", 0.0)

            if is_mcq:
                mcq_data = result.get("mcq_result")
                if mcq_data:
                    mcq_record = MCQResult(
                        evaluation_id=eval_id,
                        question_id=question.id,
                        is_correct=mcq_data["is_correct"],
                        similarity_score=mcq_data["similarity_score"],
                        explanation=mcq_data["explanation"],
                    )
                    db.add(mcq_record)
            else:
                if not result.get("criterion_scores"):
                    # No rubric criteria means nothing was actually assessed.
                    # Recording a silent 0 would fail the whole class on this
                    # question with no trace anywhere.
                    review_notes.append(
                        f"Question {question.order_index} has no marking criteria, "
                        f"so its {question.marks:g} marks could not be awarded "
                        f"automatically."
                    )
                for item in result.get("criterion_scores", []):
                    score_record = CriterionScore(
                        evaluation_id=eval_id,
                        criterion_id=uuid.UUID(item["criterion_id"]),
                        score=item["score"],
                        feedback=item["feedback"],
                        similarity_score=item["similarity_score"],
                    )
                    db.add(score_record)

            await db.flush()

        evaluation.total_score = total_score
        evaluation.needs_review = True
        evaluation.review_reason = " ".join(review_notes) or (
            "AI evaluation is complete and is waiting for teacher approval."
        )
        submission.total_score = total_score
        submission.status = SubmissionStatus.submitted

        db.add(evaluation)
        db.add(submission)
        await db.flush()

    async def evaluate_assignment_submission(
        self, assignment_submission_id: uuid.UUID, db: AsyncSession = None
    ):
        if db is None:
            async def work():
                async with AsyncSessionLocal() as own_db:
                    await self._guard(
                        assignment_submission_id,
                        own_db,
                        self._do_evaluate_assignment,
                        self._mark_assignment_grading_failed,
                    )

            await grading_queue.run(assignment_submission_id, work)
            return
        await self._guard(
            assignment_submission_id,
            db,
            self._do_evaluate_assignment,
            self._mark_assignment_grading_failed,
        )

    async def _guard(self, target_id, db, work, record_failure):
        try:
            await work(target_id, db)
            await db.commit()
        except Exception as exc:
            logger.exception("Grading failed for %s", target_id)
            await db.rollback()
            await record_failure(target_id, self._explain(exc, Purpose.grading))

    async def _mark_assignment_grading_failed(
        self, assignment_submission_id: uuid.UUID, reason: str = ""
    ):
        try:
            async with AsyncSessionLocal() as db:
                submission = await db.scalar(
                    select(AssignmentSubmission).where(
                        AssignmentSubmission.id == assignment_submission_id
                    )
                )
                if submission and submission.status != SubmissionStatus.evaluated:
                    submission.status = SubmissionStatus.grading_failed
                    submission.raw_score = None
                    submission.total_score = None
                    db.add(submission)
                    if reason:
                        db.add(
                            Evaluation(
                                assignment_submission_id=assignment_submission_id,
                                total_score=0.0,
                                needs_review=True,
                                review_reason=reason[:2000],
                            )
                        )
                    await db.commit()
        except Exception:
            logger.exception(
                "Could not record grading failure for assignment submission %s",
                assignment_submission_id,
            )

    async def _do_evaluate_assignment(
        self, assignment_submission_id: uuid.UUID, db: AsyncSession
    ):
        submission = await db.scalar(
            select(AssignmentSubmission)
            .where(AssignmentSubmission.id == assignment_submission_id)
            .options(selectinload(AssignmentSubmission.attachments))
        )
        if not submission:
            return

        if submission.status == SubmissionStatus.evaluated:
            return

        if submission.status == SubmissionStatus.grading_failed:
            stale = await db.execute(
                select(Evaluation).where(
                    Evaluation.assignment_submission_id == assignment_submission_id
                )
            )
            for row in stale.scalars().all():
                await db.delete(row)
            await db.flush()
        else:
            existing = await db.scalar(
                select(Evaluation.id)
                .where(Evaluation.assignment_submission_id == assignment_submission_id)
                .limit(1)
            )
            if existing is not None:
                return

        assignment = await db.scalar(
            select(Assignment)
            .where(Assignment.id == submission.assignment_id)
            .options(selectinload(Assignment.criteria))
        )
        if not assignment:
            return

        criteria = [
            {
                "id": str(c.id),
                "criterion_name": c.criterion_name,
                "description": c.description,
                "keywords": c.keywords,
                "marks": c.marks,
                "weight": c.weight,
            }
            for c in assignment.criteria
        ]

        from graph.graph import workflow

        eval_id = uuid.uuid4()
        evaluation = Evaluation(
            id=eval_id,
            assignment_submission_id=assignment_submission_id,
            total_score=0.0,
        )
        db.add(evaluation)
        await db.flush()

        review_notes: list[str] = []
        student_answer = resolve_assignment_answer(submission)
        student_documents = []

        for attachment in submission.attachments:
            if (
                attachment.extraction_status not in GRADEABLE_STATUSES
                and attachment.content_type in DIRECT_MODEL_MIME_TYPES
            ):
                doc_bytes = await db.scalar(
                    select(AnswerAttachment.content).where(
                        AnswerAttachment.id == attachment.id
                    )
                )
                if doc_bytes:
                    student_documents.append(
                        {
                            "mime_type": attachment.content_type,
                            "data": doc_bytes,
                            "filename": attachment.filename,
                        }
                    )
                    review_notes.append(
                        f"Text could not be extracted from {attachment.filename}, "
                        "so it was graded directly from the file and should be "
                        "checked against the original."
                    )

        if not criteria:
            review_notes.append(
                "This assignment has no marking criteria, so its marks could "
                "not be awarded automatically."
            )
            raw_score = 0.0
        else:
            result = await workflow.ainvoke(
                {
                    "request_type": "evaluate_subjective",
                    "submission_id": str(assignment_submission_id),
                    "question_id": str(assignment.id),
                    "student_answer": student_answer,
                    "student_document": student_documents[0] if student_documents else None,
                    "student_documents": student_documents,
                    "question_text": assignment.instructions,
                    "model_answer": assignment.model_answer or "",
                    "total_marks": assignment.total_marks,
                    "criteria": criteria,
                    "criterion_scores": [],
                    "mcq_result": None,
                    "feedback": "",
                    "final_score": 0.0,
                    "error": "",
                },
                config={"configurable": {"db": db, "evaluation_id": eval_id}},
            )

            for item in result.get("criterion_scores", []):
                db.add(
                    CriterionScore(
                        evaluation_id=eval_id,
                        criterion_id=uuid.UUID(item["criterion_id"]),
                        score=item["score"],
                        feedback=item["feedback"],
                        similarity_score=item["similarity_score"],
                    )
                )
            await db.flush()
            raw_score = float(result.get("final_score", 0.0))

        criteria_total = sum(c["marks"] for c in criteria)
        total_score = normalise_mark(raw_score, criteria_total, assignment.total_marks)

        for attachment in submission.attachments:
            if attachment.extraction_status == ExtractionStatus.low_quality:
                review_notes.append(
                    f"{attachment.filename} could not be read reliably, so this "
                    "mark should be checked against the original file."
                )
            elif attachment.quality_flag == "short":
                review_notes.append(
                    "The submission is very short, so the automatic mark is "
                    "less reliable than usual."
                )

        if criteria and abs(criteria_total - assignment.total_marks) > 0.01:
            review_notes.append(
                f"The marking criteria add up to {criteria_total:g} marks against "
                f"an assignment worth {assignment.total_marks:g}, so the mark was "
                f"scaled."
            )

        evaluation.total_score = raw_score
        evaluation.needs_review = True
        evaluation.review_reason = " ".join(review_notes) if review_notes else (
            "AI evaluation is complete and is waiting for teacher approval."
        )

        submission.raw_score = raw_score
        submission.total_score = total_score
        submission.status = SubmissionStatus.submitted

        db.add(evaluation)
        db.add(submission)
        await db.flush()



ai_service = AIService()