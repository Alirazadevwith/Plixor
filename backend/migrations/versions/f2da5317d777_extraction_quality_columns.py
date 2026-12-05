"""extraction quality columns

Revision ID: f2da5317d777
Revises: 6ca945a4fbdb
Create Date: 2026-12-05 13:11:55.032244

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "f2da5317d777"
down_revision: Union[str, None] = "6ca945a4fbdb"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

NEW_EXTRACTION_STATUS_VALUES = ("low_quality", "insufficient_text", "encrypted")


def upgrade() -> None:
    with op.batch_alter_table("answer_attachments", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("word_count", sa.Integer(), server_default="0", nullable=False)
        )
        batch_op.add_column(sa.Column("quality_flag", sa.String(length=32), nullable=True))

    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        with op.get_context().autocommit_block():
            for value in NEW_EXTRACTION_STATUS_VALUES:
                op.execute(
                    f"ALTER TYPE extractionstatus ADD VALUE IF NOT EXISTS '{value}'"
                )


def downgrade() -> None:
    with op.batch_alter_table("answer_attachments", schema=None) as batch_op:
        batch_op.drop_column("quality_flag")
        batch_op.drop_column("word_count")
