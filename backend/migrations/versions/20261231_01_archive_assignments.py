from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


revision: str = "20261231_01"
down_revision: Union[str, Sequence[str], None] = "20261230_01"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("assignments", sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("assignments", "archived_at")
