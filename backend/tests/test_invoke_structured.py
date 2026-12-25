import pytest

from services.llm_provider import invoke_structured


class Model:
    def __init__(self, *outcomes):
        self.outcomes = list(outcomes)
        self.calls = 0

    async def ainvoke(self, prompt):
        self.calls += 1
        outcome = self.outcomes.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        return outcome


@pytest.mark.asyncio
async def test_retries_when_the_model_skips_the_structured_reply():
    model = Model(RuntimeError("tool_use_failed"), "ok")

    assert await invoke_structured(model, "prompt") == "ok"
    assert model.calls == 2


@pytest.mark.asyncio
async def test_gives_up_after_three_attempts():
    model = Model(*[RuntimeError("tool_use_failed")] * 3)

    with pytest.raises(RuntimeError):
        await invoke_structured(model, "prompt")
    assert model.calls == 3


@pytest.mark.asyncio
async def test_other_errors_are_not_retried():
    model = Model(RuntimeError("invalid api key"))

    with pytest.raises(RuntimeError):
        await invoke_structured(model, "prompt")
    assert model.calls == 1
