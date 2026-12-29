import asyncio
import uuid

import pytest

from core.config import settings
from services import key_pool, llm_provider
from services.grading_queue import GradingQueue
from services.llm_provider import Purpose, get_chat_model


class RateLimited(Exception):
    status_code = 429


@pytest.fixture
def two_groq_and_one_gemini(monkeypatch):
    key_pool.reset()
    monkeypatch.setattr(settings, "GROQ_API_KEY", "gsk_1")
    monkeypatch.setattr(settings, "GROQ_API_KEYS", "gsk_1, gsk_2")
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "AIza1")
    monkeypatch.setattr(settings, "GEMINI_API_KEYS", "")
    monkeypatch.setattr(settings, "AI_PROVIDER", "")
    used = []
    failing = {}

    class Client:
        def __init__(self, key):
            self.key = key

        async def ainvoke(self, prompt):
            used.append(self.key)
            if self.key in failing:
                raise failing[self.key]
            return self.key

    monkeypatch.setattr(llm_provider, "build_client", lambda provider, purpose, key, **kw: Client(key))
    yield used, failing
    key_pool.reset()


@pytest.mark.asyncio
async def test_twenty_jobs_run_five_at_a_time_on_five_slots(monkeypatch):
    monkeypatch.setattr(settings, "GRADING_CONCURRENCY", 5)
    queue = GradingQueue()
    running, peak, slots, done = set(), [], set(), []

    def job(number):
        async def work():
            slot = key_pool.current_slot.get()
            assert slot not in running
            running.add(slot)
            slots.add(slot)
            peak.append(len(running))
            await asyncio.sleep(0.01)
            running.discard(slot)
            done.append(number)

        return queue.run(uuid.uuid4(), work)

    await asyncio.gather(*(job(n) for n in range(20)))

    assert (len(done), max(peak), slots) == (20, 5, {0, 1, 2, 3, 4})


@pytest.mark.asyncio
async def test_the_same_submission_is_not_graded_twice_at_once():
    queue = GradingQueue()
    calls = []

    async def work():
        calls.append(1)
        await asyncio.sleep(0.01)

    target = uuid.uuid4()
    await asyncio.gather(queue.run(target, work), queue.run(target, work))

    assert len(calls) == 1


@pytest.mark.asyncio
async def test_each_slot_uses_its_own_key(two_groq_and_one_gemini):
    for slot in (0, 1):
        token = key_pool.current_slot.set(slot)
        assert await get_chat_model(Purpose.grading).ainvoke("p") == f"gsk_{slot + 1}"
        key_pool.current_slot.reset(token)


@pytest.mark.asyncio
async def test_a_limited_key_hands_over_then_gemini_takes_over(two_groq_and_one_gemini):
    used, failing = two_groq_and_one_gemini
    failing["gsk_1"] = RateLimited("try again in 2m")

    assert await get_chat_model(Purpose.grading).ainvoke("p") == "gsk_2"

    failing["gsk_2"] = RateLimited("try again in 2m")
    assert await get_chat_model(Purpose.grading).ainvoke("p") == "AIza1"
    assert used == ["gsk_1", "gsk_2", "gsk_2", "AIza1"]


@pytest.mark.asyncio
async def test_it_waits_when_every_key_is_busy(two_groq_and_one_gemini):
    used, failing = two_groq_and_one_gemini
    for key in ("gsk_1", "gsk_2", "AIza1"):
        key_pool.cool("gemini" if key == "AIza1" else "groq", key, 0.05)

    assert await get_chat_model(Purpose.grading).ainvoke("p") == "gsk_1"


@pytest.mark.asyncio
async def test_an_ordinary_error_is_not_passed_around(two_groq_and_one_gemini):
    used, failing = two_groq_and_one_gemini
    failing["gsk_1"] = ValueError("bad schema")

    with pytest.raises(ValueError):
        await get_chat_model(Purpose.grading).ainvoke("p")
    assert used == ["gsk_1"]


@pytest.mark.parametrize(
    "message, seconds",
    [("try again in 1.5s", 1.5), ("try again in 7m12s", 432), ("try again in 800ms", 1.0)],
)
def test_the_providers_wait_time_is_respected(message, seconds):
    assert key_pool.cooldown_for(RateLimited(message)) == pytest.approx(seconds)
