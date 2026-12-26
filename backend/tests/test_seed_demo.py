import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import async_sessionmaker

from models.models import Evaluation, Section, Submission, User
from scripts import seed_demo
from tests.conftest import auth_headers


@pytest.fixture
def seeding(db, monkeypatch):
    monkeypatch.setattr(seed_demo, "AsyncSessionLocal", async_sessionmaker(db.bind, expire_on_commit=False))


@pytest.mark.asyncio
async def test_seeding_fills_the_app_and_only_runs_once(client, db, seeding):
    assert await seed_demo.seed("demo-password-1") is True
    assert await seed_demo.seed("demo-password-1") is False

    student = await db.scalar(select(User).where(User.email == "demo.student@example.com"))
    mine = await client.get("/api/submissions/my", headers=auth_headers(student))
    assert len(mine.json()) == 2
    evaluation = await client.get(
        f"/api/submissions/{mine.json()[0]['id']}/evaluation", headers=auth_headers(student)
    )
    assert evaluation.status_code == 200
    assert await db.scalar(select(func.count()).select_from(Evaluation)) > 20


@pytest.mark.asyncio
async def test_removing_leaves_other_accounts(db, seeding, make_user):
    other = await make_user()
    await db.commit()
    await seed_demo.seed("demo-password-1")

    assert await seed_demo.remove() == len(seed_demo.demo_emails())
    assert (await db.scalars(select(User.id))).all() == [other.id]
