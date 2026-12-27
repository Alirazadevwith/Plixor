"""allow one student account to enroll in multiple sections

Revision ID: 20261227_01
Revises: f1b3d5a7c9e2
Create Date: 2026-12-27 13:48:00
"""
from typing import Sequence, Union

from alembic import op


revision: str = "20261227_01"
down_revision: Union[str, None] = "f1b3d5a7c9e2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "sqlite":
        with op.batch_alter_table(
            "students",
            naming_convention={"uq": "uq_%(table_name)s_%(column_0_name)s"},
        ) as batch_op:
            batch_op.drop_constraint("uq_students_user_id", type_="unique")
            batch_op.create_unique_constraint(
                "uq_students_user_section", ["user_id", "section_id"]
            )
            batch_op.create_index("ix_students_section_id", ["section_id"])
        return

    op.drop_constraint("students_user_id_key", "students", type_="unique")
    op.create_unique_constraint(
        "uq_students_user_section", "students", ["user_id", "section_id"]
    )
    op.create_index("ix_students_section_id", "students", ["section_id"])


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "sqlite":
        with op.batch_alter_table(
            "students",
            naming_convention={"uq": "uq_%(table_name)s_%(column_0_name)s"},
        ) as batch_op:
            batch_op.drop_index("ix_students_section_id")
            batch_op.drop_constraint("uq_students_user_section", type_="unique")
            batch_op.create_unique_constraint("uq_students_user_id", ["user_id"])
        return

    op.drop_constraint("uq_students_user_section", "students", type_="unique")
    op.drop_index("ix_students_section_id", table_name="students")
    op.create_unique_constraint("students_user_id_key", "students", ["user_id"])
