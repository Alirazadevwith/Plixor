from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

from core.encryption import decrypt, encrypt

revision: str = "e5a7c9d1f3b2"
down_revision: Union[str, None] = "c1832ad1b9e4"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

students = sa.table(
    "students",
    sa.column("id", sa.Uuid()),
    sa.column("temporary_password", sa.Text()),
)


def _rewrite_passwords(transform) -> None:
    connection = op.get_bind()
    rows = connection.execute(
        sa.select(students.c.id, students.c.temporary_password).where(
            students.c.temporary_password.is_not(None)
        )
    ).fetchall()
    for student_id, value in rows:
        connection.execute(
            students.update()
            .where(students.c.id == student_id)
            .values(temporary_password=transform(value))
        )


def upgrade() -> None:
    if op.get_bind().dialect.name == "postgresql":
        with op.get_context().autocommit_block():
            op.execute("ALTER TYPE submissionstatus ADD VALUE IF NOT EXISTS 'grading_failed'")

    with op.batch_alter_table("students") as batch_op:
        batch_op.alter_column(
            "temporary_password", existing_type=sa.String(length=255), type_=sa.Text()
        )
    _rewrite_passwords(encrypt)


def downgrade() -> None:
    _rewrite_passwords(decrypt)
    with op.batch_alter_table("students") as batch_op:
        batch_op.alter_column(
            "temporary_password", existing_type=sa.Text(), type_=sa.String(length=255)
        )
