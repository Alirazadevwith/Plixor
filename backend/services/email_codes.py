import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.config import settings
from models.models import EmailCode, User

VERIFY = "verify"
RESET = "reset"


def _hash(user: User, purpose: str, code: str) -> str:
    return hmac.new(
        settings.SECRET_KEY.encode(), f"{user.id}:{purpose}:{code}".encode(), hashlib.sha256
    ).hexdigest()


def _as_utc(moment: datetime) -> datetime:
    return moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)


async def _find(db: AsyncSession, user: User, purpose: str) -> EmailCode | None:
    return await db.scalar(
        select(EmailCode)
        .where(EmailCode.user_id == user.id, EmailCode.purpose == purpose)
        .with_for_update()
    )


async def issue(db: AsyncSession, user: User, purpose: str) -> str | None:
    now = datetime.now(timezone.utc)
    record = await _find(db, user, purpose)
    if record is None:
        record = EmailCode(user_id=user.id, purpose=purpose, window_started_at=now, send_count=0)
        db.add(record)
    else:
        if now - _as_utc(record.sent_at) < timedelta(seconds=settings.OTP_RESEND_SECONDS):
            return None
        if now - _as_utc(record.window_started_at) >= timedelta(hours=1):
            record.window_started_at = now
            record.send_count = 0
        if record.send_count >= settings.OTP_MAX_SENDS_PER_HOUR:
            return None

    code = f"{secrets.randbelow(1_000_000):06d}"
    record.code_hash = _hash(user, purpose, code)
    record.expires_at = now + timedelta(minutes=settings.OTP_EXPIRE_MINUTES)
    record.sent_at = now
    record.send_count += 1
    record.attempts = 0
    await db.flush()
    return code


async def consume(db: AsyncSession, user: User, purpose: str, code: str) -> bool:
    record = await _find(db, user, purpose)
    if (
        record is None
        or record.attempts >= settings.OTP_MAX_ATTEMPTS
        or _as_utc(record.expires_at) < datetime.now(timezone.utc)
    ):
        return False
    if not hmac.compare_digest(record.code_hash, _hash(user, purpose, code)):
        record.attempts += 1
        await db.commit()
        return False
    await db.delete(record)
    await db.flush()
    return True
