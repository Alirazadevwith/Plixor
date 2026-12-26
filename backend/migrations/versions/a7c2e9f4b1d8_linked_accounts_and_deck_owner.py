"""linked student accounts and user-owned flashcard decks

Revision ID: a7c2e9f4b1d8
Revises: f1b3d5a7c9e2
"""

from alembic import op
import sqlalchemy as sa


revision = "a7c2e9f4b1d8"
down_revision = "f1b3d5a7c9e2"
branch_labels = None
depends_on = None


def _move_owner(old_column, new_column, parent, lookup):
    op.add_column("flashcard_decks", sa.Column(new_column, sa.Uuid(), nullable=True))
    op.execute(f"UPDATE flashcard_decks SET {new_column} = ({lookup})")
    op.execute(f"DELETE FROM flashcard_decks WHERE {new_column} IS NULL")
    op.drop_index(f"ix_flashcard_decks_{old_column[:-3]}_created", "flashcard_decks")
    with op.batch_alter_table("flashcard_decks") as batch:
        batch.drop_column(old_column)
        batch.alter_column(new_column, existing_type=sa.Uuid(), nullable=False)
        batch.create_foreign_key(
            f"fk_flashcard_decks_{new_column}",
            parent,
            [new_column],
            ["id"],
            ondelete="CASCADE",
        )
    op.create_index(
        f"ix_flashcard_decks_{new_column[:-3]}_created",
        "flashcard_decks",
        [new_column, "created_at"],
    )


def upgrade() -> None:
    op.add_column(
        "students",
        sa.Column("linked_account", sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    _move_owner(
        "student_id",
        "user_id",
        "users",
        "SELECT students.user_id FROM students WHERE students.id = flashcard_decks.student_id",
    )


def downgrade() -> None:
    _move_owner(
        "user_id",
        "student_id",
        "students",
        "SELECT students.id FROM students WHERE students.user_id = flashcard_decks.user_id",
    )
    op.drop_column("students", "linked_account")
