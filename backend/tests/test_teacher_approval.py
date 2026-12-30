from core.messages import Messages
from core.security import create_access_token, hash_password
from models.enums import UserRole
from models.models import User
from services import email_service


async def _register(client, role, email):
    return await client.post(
        "/api/auth/register",
        json={"email": email, "password": "secret123", "role": role, "full_name": "New Person"},
    )


async def _login(client, email):
    return await client.post("/api/auth/login", json={"email": email, "password": "secret123"})


async def _admin_headers(db):
    admin = User(
        email="boss@example.com",
        password_hash=hash_password("secret123"),
        role=UserRole.admin,
        full_name="Boss",
    )
    db.add(admin)
    await db.commit()
    return {"Authorization": f"Bearer {create_access_token(data={'sub': str(admin.id)})}"}


async def test_new_teacher_waits_for_approval(client, db):
    created = await _register(client, "teacher", "t@example.com")
    assert created.status_code == 201
    assert created.json()["is_approved"] is False

    blocked = await _login(client, "t@example.com")
    assert blocked.status_code == 403
    assert blocked.json()["detail"] == Messages.PENDING_APPROVAL

    token = create_access_token(data={"sub": created.json()["id"]})
    for path in ("/api/auth/me", "/api/sections", "/api/exams"):
        response = await client.get(path, headers={"Authorization": f"Bearer {token}"})
        assert response.status_code == 403, path


async def test_admin_approval_unlocks_the_teacher(client, db):
    created = await _register(client, "teacher", "t@example.com")
    headers = await _admin_headers(db)

    approved = await client.patch(
        f"/api/admin/users/{created.json()['id']}", json={"is_approved": True}, headers=headers
    )
    assert approved.status_code == 200
    assert approved.json()["is_approved"] is True
    assert (await _login(client, "t@example.com")).status_code == 200


async def test_student_needs_no_approval(client, db):
    created = await _register(client, "student", "s@example.com")
    assert created.json()["is_approved"] is True
    assert (await _login(client, "s@example.com")).status_code == 200


async def test_admin_created_teacher_is_approved(client, db):
    headers = await _admin_headers(db)
    created = await client.post(
        "/api/admin/users",
        json={"email": "made@example.com", "password": "secret123", "full_name": "Made", "role": "teacher"},
        headers=headers,
    )
    assert created.json()["is_approved"] is True


async def test_verifying_email_does_not_sign_in_an_unapproved_teacher(client, db, monkeypatch):
    sent = []

    async def send(email, name, purpose, code):
        sent.append(code)
        return True

    monkeypatch.setattr(email_service, "is_configured", lambda: True)
    monkeypatch.setattr(email_service, "send_code", send)

    await _register(client, "teacher", "t@example.com")
    verified = await client.post("/api/auth/verify-email", json={"email": "t@example.com", "code": sent[-1]})
    assert verified.status_code == 403
    assert verified.headers["x-approval-required"] == "true"
    assert "access_token" not in verified.json()

    again = await _login(client, "t@example.com")
    assert again.json()["detail"] == Messages.PENDING_APPROVAL
