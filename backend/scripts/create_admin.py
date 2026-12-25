import asyncio
import getpass
import sys

from sqlalchemy import select

from core.database import AsyncSessionLocal, engine
from core.security import hash_password
from models.enums import UserRole
from models.models import User


async def create_admin(email: str, full_name: str, password: str) -> bool:
    async with AsyncSessionLocal() as session:
        if await session.scalar(select(User).where(User.email == email)):
            return False
        session.add(
            User(
                email=email,
                password_hash=hash_password(password),
                role=UserRole.admin,
                full_name=full_name,
            )
        )
        await session.commit()
    await engine.dispose()
    return True


def main() -> int:
    email = input("Admin email: ").strip()
    full_name = input("Full name: ").strip()
    password = getpass.getpass("Password (at least 6 characters): ")
    if not email or not full_name or len(password) < 6:
        print("Email, name and a password of at least 6 characters are required.")
        return 1
    if not asyncio.run(create_admin(email, full_name, password)):
        print("An account with that email address already exists.")
        return 1
    print("Admin account created.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
