from typing import Sequence, Union


revision: str = "20261229_01"
down_revision: Union[str, Sequence[str], None] = ("a7c2e9f4b1d8", "20261228_01")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
