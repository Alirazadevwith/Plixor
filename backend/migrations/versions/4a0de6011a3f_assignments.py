"""assignments

Revision ID: 4a0de6011a3f
Revises: f2da5317d777
Create Date: 2026-12-05 21:03:24.330579

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "4a0de6011a3f"
down_revision: Union[str, None] = "f2da5317d777"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

SUBMISSION_STATUS_VALUES = ("in_progress", "submitted", "evaluated", "grading_failed")
ASSIGNMENT_STATUS_VALUES = ("draft", "active", "closed")

ONE_PARENT = {
    "rubric_criteria": (
        "ck_rubric_criteria_one_parent",
        "(question_id IS NOT NULL AND assignment_id IS NULL) OR "
        "(question_id IS NULL AND assignment_id IS NOT NULL)",
    ),
    "answer_attachments": (
        "ck_answer_attachments_one_parent",
        "(answer_id IS NOT NULL AND assignment_submission_id IS NULL) OR "
        "(answer_id IS NULL AND assignment_submission_id IS NOT NULL)",
    ),
    "evaluations": (
        "ck_evaluations_one_parent",
        "(submission_id IS NOT NULL AND assignment_submission_id IS NULL) OR "
        "(submission_id IS NULL AND assignment_submission_id IS NOT NULL)",
    ),
}


def _existing_submission_status(bind):
    if bind.dialect.name == "postgresql":
        return postgresql.ENUM(
            *SUBMISSION_STATUS_VALUES, name="submissionstatus", create_type=False
        )
    return sa.Enum(*SUBMISSION_STATUS_VALUES, name="submissionstatus")


def upgrade() -> None:
    bind = op.get_bind()

    op.create_table(
        "assignments",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("instructions", sa.Text(), nullable=False),
        sa.Column("model_answer", sa.Text(), nullable=True),
        sa.Column("total_marks", sa.Float(), nullable=False),
        sa.Column("section_id", sa.Uuid(), nullable=False),
        sa.Column("teacher_id", sa.Uuid(), nullable=False),
        sa.Column("due_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("cutoff_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "status",
            sa.Enum(*ASSIGNMENT_STATUS_VALUES, name="assignmentstatus"),
            nullable=False,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["section_id"], ["sections.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["teacher_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_table(
        "assignment_submissions",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("assignment_id", sa.Uuid(), nullable=False),
        sa.Column("student_id", sa.Uuid(), nullable=False),
        sa.Column("status", _existing_submission_status(bind), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("raw_score", sa.Float(), nullable=True),
        sa.Column("total_score", sa.Float(), nullable=True),
        sa.Column("is_late", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["assignment_id"], ["assignments.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["student_id"], ["students.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "assignment_id", "student_id", name="uq_assignment_submissions_student"
        ),
    )

    with op.batch_alter_table("rubric_criteria", schema=None) as batch_op:
        batch_op.add_column(sa.Column("assignment_id", sa.Uuid(), nullable=True))
        batch_op.alter_column("question_id", existing_type=sa.Uuid(), nullable=True)
        batch_op.create_foreign_key(
            "fk_rubric_criteria_assignment_id",
            "assignments",
            ["assignment_id"],
            ["id"],
            ondelete="CASCADE",
        )
        batch_op.create_check_constraint(*ONE_PARENT["rubric_criteria"])

    with op.batch_alter_table("answer_attachments", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("assignment_submission_id", sa.Uuid(), nullable=True)
        )
        batch_op.alter_column("answer_id", existing_type=sa.Uuid(), nullable=True)
        batch_op.create_unique_constraint(
            "uq_answer_attachments_assignment_submission_id",
            ["assignment_submission_id"],
        )
        batch_op.create_foreign_key(
            "fk_answer_attachments_assignment_submission_id",
            "assignment_submissions",
            ["assignment_submission_id"],
            ["id"],
            ondelete="CASCADE",
        )
        batch_op.create_check_constraint(*ONE_PARENT["answer_attachments"])

    with op.batch_alter_table("evaluations", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("assignment_submission_id", sa.Uuid(), nullable=True)
        )
        batch_op.alter_column("submission_id", existing_type=sa.Uuid(), nullable=True)
        batch_op.create_unique_constraint(
            "uq_evaluations_assignment_submission_id", ["assignment_submission_id"]
        )
        batch_op.create_foreign_key(
            "fk_evaluations_assignment_submission_id",
            "assignment_submissions",
            ["assignment_submission_id"],
            ["id"],
            ondelete="CASCADE",
        )
        batch_op.create_check_constraint(*ONE_PARENT["evaluations"])


def downgrade() -> None:
    with op.batch_alter_table("evaluations", schema=None) as batch_op:
        batch_op.drop_constraint("ck_evaluations_one_parent", type_="check")
        batch_op.drop_constraint(
            "fk_evaluations_assignment_submission_id", type_="foreignkey"
        )
        batch_op.drop_constraint(
            "uq_evaluations_assignment_submission_id", type_="unique"
        )
        batch_op.drop_column("assignment_submission_id")
        batch_op.alter_column("submission_id", existing_type=sa.Uuid(), nullable=False)

    with op.batch_alter_table("answer_attachments", schema=None) as batch_op:
        batch_op.drop_constraint("ck_answer_attachments_one_parent", type_="check")
        batch_op.drop_constraint(
            "fk_answer_attachments_assignment_submission_id", type_="foreignkey"
        )
        batch_op.drop_constraint(
            "uq_answer_attachments_assignment_submission_id", type_="unique"
        )
        batch_op.drop_column("assignment_submission_id")
        batch_op.alter_column("answer_id", existing_type=sa.Uuid(), nullable=False)

    with op.batch_alter_table("rubric_criteria", schema=None) as batch_op:
        batch_op.drop_constraint("ck_rubric_criteria_one_parent", type_="check")
        batch_op.drop_constraint(
            "fk_rubric_criteria_assignment_id", type_="foreignkey"
        )
        batch_op.drop_column("assignment_id")
        batch_op.alter_column("question_id", existing_type=sa.Uuid(), nullable=False)

    op.drop_table("assignment_submissions")
    op.drop_table("assignments")
    sa.Enum(name="assignmentstatus").drop(op.get_bind(), checkfirst=True)
