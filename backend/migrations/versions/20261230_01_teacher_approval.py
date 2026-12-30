from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


revision: str = "20261230_01"
down_revision: Union[str, Sequence[str], None] = "20261229_01"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("is_approved", sa.Boolean(), server_default=sa.true(), nullable=False),
    )


def downgrade() -> None:
    op.drop_column("users", "is_approved")
