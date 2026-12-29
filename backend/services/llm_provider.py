"""Which LLM provider runs, and with which model.

Keys come from `.env`. Several can be listed, separated by commas:

    GROQ_API_KEYS=key1,key2,key3,key4,key5
    GEMINI_API_KEY=...

Groq is used first and Gemini is the backup; `AI_PROVIDER` swaps them. A call
that hits a limit or a bad key moves to the next key, then to the backup.

Nothing here is required at import time. The app boots, serves login, sections,
exams and document upload with no key at all; only the AI calls fail, and they
fail with a message that says which variable to fill.
"""

import asyncio
import enum
import logging
import time
from typing import Optional

from core.messages import Messages
from services import key_pool

logger = logging.getLogger(__name__)

# Values the shipped .env.example uses as placeholders. Treating them as real
# keys would send a doomed request and report an auth error instead of "you
# have not configured a provider yet".
PLACEHOLDERS = {"replace_me", "your-groq-api-key", "your-gemini-api-key",
                "changeme", "todo", "none"}


class Provider(str, enum.Enum):
    gemini = "gemini"
    groq = "groq"


class Purpose(str, enum.Enum):
    """What the call is for. Grading decides a student's marks and has to be
    defensible to that student; generation produces a draft a teacher edits."""

    grading = "grading"
    generation = "generation"


PRECEDENCE = (Provider.groq, Provider.gemini)

ENV_VAR = {
    Provider.gemini: "GEMINI_API_KEY",
    Provider.groq: "GROQ_API_KEY",
}

# Which Settings field holds each model id. Resolved at call time, not import
# time, so changing one in the environment actually takes effect -- and so a
# test can monkeypatch it.
#
# Grading is never given a smaller model than generation. The original code had
# this backwards: generation ran on llama-3.3-70b while grading -- the call that
# assigns marks -- ran on llama-3.1-8b-instant. The defaults live in
# core/config.py; the Groq ones are verified against GET /openai/v1/models,
# because the llama ids are not served to every account.
MODEL_SETTING = {
    (Provider.gemini, Purpose.grading): "GEMINI_GRADING_MODEL",
    (Provider.gemini, Purpose.generation): "GEMINI_GENERATION_MODEL",
    (Provider.groq, Purpose.grading): "GROQ_GRADING_MODEL",
    (Provider.groq, Purpose.generation): "GROQ_GENERATION_MODEL",
}


def _is_set(key: Optional[str], provider: Provider) -> bool:
    value = (key or "").strip()
    if not value or value.lower() in PLACEHOLDERS:
        return False

    if provider == Provider.groq:
        return value.startswith("gsk_")
    if provider == Provider.gemini:
        return value.startswith(("AIza", "AQ."))
    return False


def resolve_provider(
    groq_key: str = "",
    gemini_key: str = "",
    override: str = "",
) -> Optional[Provider]:
    """The provider to use, or None when no key is configured.

    Raises ValueError if `override` names an unknown provider, or one whose key
    is not filled -- a misconfiguration worth failing loudly on rather than
    silently falling back to a provider the operator did not choose.
    """
    available = {
        Provider.groq: _is_set(groq_key, Provider.groq),
        Provider.gemini: _is_set(gemini_key, Provider.gemini),
    }

    wanted = (override or "").strip().lower()
    if wanted:
        try:
            provider = Provider(wanted)
        except ValueError:
            raise ValueError(
                f"AI_PROVIDER={override!r} is not a provider. "
                f"Use one of: {', '.join(p.value for p in Provider)}."
            ) from None
        if not available[provider]:
            raise ValueError(
                f"AI_PROVIDER={provider.value!r} is selected but "
                f"{ENV_VAR[provider]} is not set in your environment."
            )
        return provider

    for provider in PRECEDENCE:
        if available[provider]:
            return provider
    return None


def keys_for(provider: Provider) -> list[str]:
    from core.config import settings

    single = getattr(settings, ENV_VAR[provider])
    several = getattr(settings, ENV_VAR[provider] + "S")
    return [key for key in key_pool.parse_keys(single, several) if _is_set(key, provider)]


def active_provider() -> Optional[Provider]:
    from core.config import settings

    return resolve_provider(
        groq_key=next(iter(keys_for(Provider.groq)), ""),
        gemini_key=next(iter(keys_for(Provider.gemini)), ""),
        override=settings.AI_PROVIDER,
    )


def model_for(provider: Provider, purpose: Purpose) -> str:
    """The configured model id for this provider and purpose."""
    from core.config import settings

    return getattr(settings, MODEL_SETTING[(provider, purpose)])


def describe_configuration() -> str:
    """One line for the startup log, naming the active provider and models."""
    try:
        provider = active_provider()
    except ValueError as exc:
        # Startup log line, read by an operator -- not user-facing copy.
        return f"AI provider misconfigured: {exc}"

    if provider is None:
        return (
            "AI provider: none configured. Set GEMINI_API_KEY or "
            "GROQ_API_KEY to enable question generation, rubric generation "
            "and subjective grading."
        )

    grading = model_for(provider, Purpose.grading)
    generation = model_for(provider, Purpose.generation)
    backups = [
        f"{other.value} ({len(keys_for(other))} key(s))"
        for other in PRECEDENCE
        if other is not provider and keys_for(other)
    ]
    return (
        f"AI provider: {provider.value} with {len(keys_for(provider))} key(s) "
        f"(grading={grading}, generation={generation}); "
        f"backup: {', '.join(backups) or 'none'}"
    )


def build_client(provider: Provider, purpose: Purpose, key: str, **kwargs):
    model = model_for(provider, purpose)

    if provider is Provider.gemini:
        from langchain_google_genai import ChatGoogleGenerativeAI

        return ChatGoogleGenerativeAI(
            model=model,
            google_api_key=key,
            timeout=kwargs.pop("timeout", 60),
            max_retries=kwargs.pop("max_retries", 1),
            **kwargs,
        )

    from langchain_groq import ChatGroq

    return ChatGroq(
        model_name=model,
        groq_api_key=key,
        request_timeout=kwargs.pop("request_timeout", 60),
        max_retries=kwargs.pop("max_retries", 0),
        **kwargs,
    )


def candidates(primary: Provider) -> list[tuple[Provider, str]]:
    ordered: list[tuple[Provider, str]] = []
    for provider in (primary, *(p for p in PRECEDENCE if p is not primary)):
        keys = keys_for(provider)
        if keys:
            start = key_pool.current_slot.get() % len(keys)
            ordered += [(provider, key) for key in keys[start:] + keys[:start]]
    return ordered


MAX_WAIT_SECONDS = {Purpose.grading: 600.0, Purpose.generation: 25.0}


class FailoverModel:
    def __init__(self, primary: Provider, purpose: Purpose, schema=None, **kwargs):
        self.primary = primary
        self.purpose = purpose
        self.schema = schema
        self.kwargs = kwargs

    def with_structured_output(self, schema) -> "FailoverModel":
        return FailoverModel(self.primary, self.purpose, schema, **self.kwargs)

    async def ainvoke(self, prompt):
        deadline = time.monotonic() + MAX_WAIT_SECONDS[self.purpose]
        last_error: Optional[Exception] = None

        while True:
            options = candidates(self.primary)
            for provider, key in options:
                if key_pool.seconds_until_ready(provider.value, key) > 0:
                    continue
                client = build_client(provider, self.purpose, key, **dict(self.kwargs))
                if self.schema is not None:
                    client = client.with_structured_output(self.schema)
                try:
                    return await client.ainvoke(prompt)
                except Exception as exc:
                    seconds = key_pool.cooldown_for(exc)
                    if seconds is None:
                        raise
                    last_error = exc
                    key_pool.cool(provider.value, key, seconds)
                    logger.warning(
                        "%s key %s unavailable for %.0fs: %s",
                        provider.value,
                        keys_for(provider).index(key) + 1,
                        seconds,
                        type(exc).__name__,
                    )

            wait = min(
                key_pool.seconds_until_ready(provider.value, key)
                for provider, key in options
            )
            if time.monotonic() + wait > deadline:
                raise last_error or RuntimeError("429 rate limit: every AI key is busy")
            await asyncio.sleep(wait + 0.1)


def get_chat_model(purpose: Purpose, **kwargs):
    """A model for `purpose` that fails over across every configured key.

    It supports `.ainvoke()` and `.with_structured_output()`, which is all the
    grading pipeline relies on.
    """
    provider = active_provider()

    if provider is None:
        logger.error(
            "No AI provider configured: set GEMINI_API_KEY or GROQ_API_KEY."
        )
        raise NoProviderConfigured(Messages.GRADING_NOT_CONFIGURED)

    return FailoverModel(provider, purpose, **kwargs)


async def invoke_structured(structured_llm, prompt, attempts: int = 3):
    for attempt in range(1, attempts + 1):
        try:
            return await structured_llm.ainvoke(prompt)
        except Exception as exc:
            if "tool_use_failed" not in str(exc) or attempt == attempts:
                raise
            logger.warning("Model skipped the structured reply, attempt %s", attempt)


def explain_provider_error(exc: Exception, provider: Provider, purpose: Purpose) -> str:
    """Plain-language copy for a provider failure.

    The raw text -- a 404 body, an auth error, a rate-limit payload -- is
    logged with the setting an operator would need to change. What reaches the
    teacher says what happened and who can fix it, because no amount of
    provider JSON helps someone marking papers.
    """
    raw = str(exc)
    lowered = raw.lower()

    if "model_not_found" in lowered or "does not exist" in lowered:
        logger.error(
            "Configured %s model for %s is unavailable (setting %s): %s",
            provider.value, purpose.value, MODEL_SETTING[(provider, purpose)], raw,
        )
        return (
            Messages.GENERATION_MODEL_UNAVAILABLE
            if purpose == Purpose.generation
            else Messages.GRADING_MODEL_UNAVAILABLE
        )

    if "invalid api key" in lowered or "401" in raw or "unauthenticated" in lowered:
        logger.error(
            "%s rejected the API key (setting %s): %s",
            provider.value, ENV_VAR[provider], raw,
        )
        return (
            Messages.GENERATION_MODEL_UNAVAILABLE
            if purpose == Purpose.generation
            else Messages.GRADING_MODEL_UNAVAILABLE
        )

    if "rate limit" in lowered or "429" in raw:
        logger.warning("%s rate limited: %s", provider.value, raw)
        return Messages.GRADING_BUSY

    logger.error("%s AI call failed for %s: %s", provider.value, purpose.value, raw)
    if purpose == Purpose.generation:
        return Messages.GENERATION_UNAVAILABLE
    return Messages.GRADING_UNAVAILABLE


class NoProviderConfigured(RuntimeError):
    """Raised when an AI call is attempted with no provider key set."""
