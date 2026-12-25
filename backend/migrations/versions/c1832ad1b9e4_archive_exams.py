"""preserve exam results when archiving exams

Revision ID: c1832ad1b9e4
Revises: d9e3f1a2b4c5
Create Date: 2026-12-24 00:00:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "c1832ad1b9e4"
down_revision: Union[str, None] = "d9e3f1a2b4c5"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("exams", sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("exams", "archived_at")