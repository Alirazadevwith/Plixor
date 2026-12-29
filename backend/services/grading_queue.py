import asyncio
import logging
import uuid
from typing import Awaitable, Callable

from sqlalchemy import select

from core.config import settings
from models.models import AssignmentSubmission, Evaluation, Submission
from models.enums import SubmissionStatus
from services.key_pool import current_slot

logger = logging.getLogger(__name__)


class GradingQueue:
    def __init__(self) -> None:
        self._loop = None
        self._slots: asyncio.Queue | None = None
        self._active: set[uuid.UUID] = set()
        self._tasks: set[asyncio.Task] = set()

    def _free_slots(self) -> asyncio.Queue:
        loop = asyncio.get_running_loop()
        if self._loop is not loop:
            self._loop = loop
            self._active = set()
            self._tasks = set()
            self._slots = asyncio.Queue()
            for slot in range(max(1, settings.GRADING_CONCURRENCY)):
                self._slots.put_nowait(slot)
        return self._slots

    async def run(self, target_id: uuid.UUID, work: Callable[[], Awaitable[None]]) -> None:
        slots = self._free_slots()
        if target_id in self._active:
            return
        self._active.add(target_id)
        try:
            slot = await slots.get()
            token = current_slot.set(slot)
            try:
                await work()
            finally:
                current_slot.reset(token)
                slots.put_nowait(slot)
        finally:
            self._active.discard(target_id)

    def spawn(self, job: Awaitable[None]) -> None:
        task = asyncio.create_task(job)
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    async def recover(self) -> int:
        from core.database import AsyncSessionLocal
        from services.ai_service import ai_service

        async with AsyncSessionLocal() as db:
            exams = (
                await db.scalars(
                    select(Submission.id).where(
                        Submission.status == SubmissionStatus.submitted,
                        ~select(Evaluation.id)
                        .where(Evaluation.submission_id == Submission.id)
                        .exists(),
                    )
                )
            ).all()
            assignments = (
                await db.scalars(
                    select(AssignmentSubmission.id).where(
                        AssignmentSubmission.status == SubmissionStatus.submitted,
                        ~select(Evaluation.id)
                        .where(Evaluation.assignment_submission_id == AssignmentSubmission.id)
                        .exists(),
                    )
                )
            ).all()
        for submission_id in exams:
            self.spawn(ai_service.evaluate_submission(submission_id))
        for submission_id in assignments:
            self.spawn(ai_service.evaluate_assignment_submission(submission_id))
        return len(exams) + len(assignments)

    async def stop(self) -> None:
        tasks = list(self._tasks)
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)


grading_queue = GradingQueue()
