import pytest
from sqlalchemy import select

from core.config import settings
from core.security import create_access_token
from models.models import EmailCode, User
from services import email_service

PASSWORD = "password123"


@pytest.fixture
def outbox(monkeypatch):
    sent = []

    async def fake_send(recipient, full_name, purpose, code):
        sent.append((recipient, purpose, code))
        return True

    monkeypatch.setattr(settings, "SMTP_USERNAME", "sender@example.com")
    monkeypatch.setattr(settings, "SMTP_PASSWORD", "app-password")
    monkeypatch.setattr(email_service, "send_code", fake_send)
    return sent


async def register(client, email="new@example.com"):
    return await client.post(
        "/api/auth/register",
        json={"email": email, "password": PASSWORD, "role": "student", "full_name": "New User"},
    )


async def login(client, password=PASSWORD, email="new@example.com"):
    return await client.post("/api/auth/login", json={"email": email, "password": password})


def wrong(code):
    return f"{(int(code) + 1) % 1_000_000:06d}"


async def test_sign_up_needs_the_emailed_code_before_sign_in(client, outbox):
    res = await register(client)
    assert res.status_code == 201
    assert res.json()["verification_required"] is True

    blocked = await login(client)
    assert blocked.status_code == 403
    assert blocked.headers["x-verification-required"] == "true"

    code = outbox[0][2]
    bad = await client.post(
        "/api/auth/verify-email", json={"email": "new@example.com", "code": wrong(code)}
    )
    assert bad.status_code == 400

    good = await client.post(
        "/api/auth/verify-email", json={"email": "new@example.com", "code": code}
    )
    assert good.status_code == 200
    assert good.json()["access_token"]
    assert (await login(client)).status_code == 200


async def test_code_locks_after_too_many_wrong_attempts(client, outbox):
    await register(client)
    code = outbox[0][2]
    for _ in range(settings.OTP_MAX_ATTEMPTS):
        await client.post(
            "/api/auth/verify-email", json={"email": "new@example.com", "code": wrong(code)}
        )
    res = await client.post(
        "/api/auth/verify-email", json={"email": "new@example.com", "code": code}
    )
    assert res.status_code == 400


async def test_resend_respects_the_cooldown(client, outbox):
    await register(client)
    res = await client.post("/api/auth/resend-code", json={"email": "new@example.com"})
    assert res.status_code == 200
    assert len(outbox) == 1


async def test_failed_delivery_does_not_create_the_account(client, db, outbox, monkeypatch):
    async def failing_send(*args):
        return False

    monkeypatch.setattr(email_service, "send_code", failing_send)
    res = await register(client)
    assert res.status_code == 503
    await db.rollback()
    assert await db.scalar(select(User).where(User.email == "new@example.com")) is None


async def test_change_password_updates_login_credentials(client, make_user):
    user = await make_user(email="ali@example.com", password="old-password")
    headers = {"Authorization": f"Bearer {create_access_token({'sub': str(user.id)})}"}

    res = await client.put(
        "/api/auth/me",
        headers=headers,
        json={"current_password": "old-password", "password": "new-password"},
    )
    assert res.status_code == 200
    assert (await login(client, "new-password", "ali@example.com")).status_code == 200


async def test_login_email_is_case_insensitive(client, make_user):
    await make_user(email="ali@example.com", password="password123")
    res = await client.post(
        "/api/auth/login",
        json={"email": "ALI@EXAMPLE.COM", "password": "password123"},
    )
    assert res.status_code == 200


async def test_forgot_password_changes_the_password_once(client, db, outbox, make_user):
    await make_user(email="new@example.com")
    res = await client.post("/api/auth/forgot-password", json={"email": "new@example.com"})
    assert res.status_code == 200
    code = outbox[-1][2]
    body = {"email": "new@example.com", "code": code, "password": "brand-new-pass"}

    assert (await client.post("/api/auth/reset-password", json=body)).status_code == 200
    assert (await login(client, "brand-new-pass")).status_code == 200
    assert (await client.post("/api/auth/reset-password", json=body)).status_code == 400
    assert await db.scalar(select(EmailCode)) is None


async def test_forgot_password_does_not_reveal_unknown_emails(client, outbox):
    res = await client.post("/api/auth/forgot-password", json={"email": "nobody@example.com"})
    assert res.status_code == 200
    assert outbox == []


async def test_sign_up_works_as_before_without_email_setup(client):
    res = await register(client)
    assert res.json()["verification_required"] is False
    assert (await login(client)).status_code == 200


def test_message_carries_the_code():
    message = email_service.build_message("a@example.com", "<Ann>", "reset", "012345")
    assert "012345" in message.get_body(("plain",)).get_content()
    assert "&lt;Ann&gt;" in message.get_body(("html",)).get_content()
