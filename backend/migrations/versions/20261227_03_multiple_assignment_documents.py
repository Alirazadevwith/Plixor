"""allow multiple documents per assignment submission

Revision ID: 20261227_03
Revises: 20261227_02
Create Date: 2026-12-27 23:20:00
"""
from typing import Sequence, Union

from alembic import op


revision: str = "20261227_03"
down_revision: Union[str, None] = "20261227_02"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "sqlite":
        with op.batch_alter_table("answer_attachments") as batch_op:
            batch_op.drop_constraint(
                "uq_answer_attachments_assignment_submission_id", type_="unique"
            )
            batch_op.create_index(
                "ix_answer_attachments_assignment_submission_id",
                ["assignment_submission_id"],
            )
        return

    op.drop_constraint(
        "uq_answer_attachments_assignment_submission_id",
        "answer_attachments",
        type_="unique",
    )
    op.create_index(
        "ix_answer_attachments_assignment_submission_id",
        "answer_attachments",
        ["assignment_submission_id"],
    )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "sqlite":
        with op.batch_alter_table("answer_attachments") as batch_op:
            batch_op.drop_index("ix_answer_attachments_assignment_submission_id")
            batch_op.create_unique_constraint(
                "uq_answer_attachments_assignment_submission_id",
                ["assignment_submission_id"],
            )
        return

    op.drop_index(
        "ix_answer_attachments_assignment_submission_id",
        table_name="answer_attachments",
    )
    op.create_unique_constraint(
        "uq_answer_attachments_assignment_submission_id",
        "answer_attachments",
        ["assignment_submission_id"],
    )
