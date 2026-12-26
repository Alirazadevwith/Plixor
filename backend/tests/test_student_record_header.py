import pytest

from models.models import UserRole
from tests.conftest import auth_headers


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "path",
    [
        "/api/submissions/my",
        "/api/exams/student/available",
        "/api/assignments/student/available",
    ],
)
async def test_student_without_a_section_is_flagged(client, make_user, path):
    user = await make_user(role=UserRole.student)

    response = await client.get(path, headers=auth_headers(user))

    assert response.status_code == 404
    assert response.headers["X-Student-Record-Missing"] == "true"
