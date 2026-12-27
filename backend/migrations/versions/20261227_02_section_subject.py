"""add subject to sections

Revision ID: 20261227_02
Revises: 20261227_01
Create Date: 2026-12-27 19:10:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261227_02"
down_revision: Union[str, None] = "20261227_01"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "sqlite":
        with op.batch_alter_table("sections") as batch_op:
            batch_op.add_column(
                sa.Column("subject", sa.String(length=255), nullable=False, server_default="General")
            )
        return

    op.add_column(
        "sections",
        sa.Column("subject", sa.String(length=255), nullable=False, server_default="General"),
    )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "sqlite":
        with op.batch_alter_table("sections") as batch_op:
            batch_op.drop_column("subject")
        return

    op.drop_column("sections", "subject")
