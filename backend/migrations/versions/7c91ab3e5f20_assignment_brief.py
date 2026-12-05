"""assignment brief attachment

Revision ID: 7c91ab3e5f20
Revises: 4a0de6011a3f
Create Date: 2026-12-05 22:10:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "7c91ab3e5f20"
down_revision: Union[str, None] = "4a0de6011a3f"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

THREE_PARENT = (
    "(CASE WHEN answer_id IS NOT NULL THEN 1 ELSE 0 END + "
    "CASE WHEN assignment_submission_id IS NOT NULL THEN 1 ELSE 0 END + "
    "CASE WHEN assignment_id IS NOT NULL THEN 1 ELSE 0 END) = 1"
)

TWO_PARENT = (
    "(answer_id IS NOT NULL AND assignment_submission_id IS NULL) OR "
    "(answer_id IS NULL AND assignment_submission_id IS NOT NULL)"
)


def upgrade() -> None:
    with op.batch_alter_table("answer_attachments", schema=None) as batch_op:
        batch_op.add_column(sa.Column("assignment_id", sa.Uuid(), nullable=True))
        batch_op.drop_constraint("ck_answer_attachments_one_parent", type_="check")
        batch_op.create_unique_constraint(
            "uq_answer_attachments_assignment_id", ["assignment_id"]
        )
        batch_op.create_foreign_key(
            "fk_answer_attachments_assignment_id",
            "assignments",
            ["assignment_id"],
            ["id"],
            ondelete="CASCADE",
        )
        batch_op.create_check_constraint(
            "ck_answer_attachments_one_parent", THREE_PARENT
        )


def downgrade() -> None:
    with op.batch_alter_table("answer_attachments", schema=None) as batch_op:
        batch_op.drop_constraint("ck_answer_attachments_one_parent", type_="check")
        batch_op.drop_constraint(
            "fk_answer_attachments_assignment_id", type_="foreignkey"
        )
        batch_op.drop_constraint(
            "uq_answer_attachments_assignment_id", type_="unique"
        )
        batch_op.drop_column("assignment_id")
        batch_op.create_check_constraint(
            "ck_answer_attachments_one_parent", TWO_PARENT
        )
