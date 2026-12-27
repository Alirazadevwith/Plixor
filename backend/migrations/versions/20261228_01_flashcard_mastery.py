"""track mastered flashcards

Revision ID: 20261228_01
Revises: 20261227_03
Create Date: 2026-12-28 01:20:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261228_01"
down_revision: Union[str, None] = "20261227_03"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "flashcards",
        sa.Column("is_mastered", sa.Boolean(), server_default=sa.false(), nullable=False),
    )


def downgrade() -> None:
    op.drop_column("flashcards", "is_mastered")
