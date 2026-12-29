import re
import time
from contextvars import ContextVar

current_slot: ContextVar[int] = ContextVar("grading_slot", default=0)

_cooling_until: dict[tuple[str, str], float] = {}

BAD_KEY_SECONDS = 3600.0
TRANSIENT_SECONDS = 10.0
DEFAULT_LIMIT_SECONDS = 30.0


def parse_keys(*values: str) -> list[str]:
    keys: list[str] = []
    for value in values:
        for key in (value or "").split(","):
            key = key.strip()
            if key and key not in keys:
                keys.append(key)
    return keys


def cool(provider: str, key: str, seconds: float) -> None:
    _cooling_until[(provider, key)] = time.monotonic() + seconds


def seconds_until_ready(provider: str, key: str) -> float:
    return max(0.0, _cooling_until.get((provider, key), 0.0) - time.monotonic())


def reset() -> None:
    _cooling_until.clear()


def _suggested_wait(exc: Exception) -> float:
    response = getattr(exc, "response", None)
    header = getattr(response, "headers", {}).get("retry-after")
    try:
        return float(header)
    except (TypeError, ValueError):
        pass
    found = re.search(r"try again in (?:(\d+)h)?(?:(\d+)m(?!s))?([\d.]+)?(ms|s)?", str(exc).lower())
    if not found or not any(found.groups()[:3]):
        return DEFAULT_LIMIT_SECONDS
    hours, minutes, amount, unit = found.groups()
    seconds = float(amount or 0) / (1000 if unit == "ms" else 1)
    return int(hours or 0) * 3600 + int(minutes or 0) * 60 + seconds


def cooldown_for(exc: Exception) -> float | None:
    status = getattr(exc, "status_code", None) or getattr(exc, "code", None)
    text = str(exc).lower()
    name = type(exc).__name__.lower()

    if "tool_use_failed" in text:
        return None
    if status == 429 or "rate limit" in text or "resource_exhausted" in text or "quota" in text or "429" in text:
        return max(1.0, _suggested_wait(exc))
    if status in (401, 403) or "invalid api key" in text or "api key not valid" in text or "model_not_found" in text:
        return BAD_KEY_SECONDS
    if status == 413 or "request too large" in text:
        return TRANSIENT_SECONDS
    if (isinstance(status, int) and status >= 500) or "timeout" in name or "connection" in name or "unavailable" in name:
        return TRANSIENT_SECONDS
    return None
