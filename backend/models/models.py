import uuid
from datetime import datetime, timezone
from typing import List, Optional
from sqlalchemy import (
    false,
    String,
    Boolean,
    Integer,
    Float,
    DateTime,
    ForeignKey,
    JSON,
    LargeBinary,
    Text,
    Enum as SQLEnum,
    Uuid,
    CheckConstraint,
    UniqueConstraint,
    Index,
    true,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship, deferred
from core.database import Base
from core.encryption import EncryptedText
from models.enums import (
    AssignmentStatus,
    ExtractionStatus,
    UserRole,
    ExamType,
    ExamStatus,
    QuestionType,
    SubmissionStatus,
    Difficulty,
    BloomLevel,
)


class User(Base):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[UserRole] = mapped_column(SQLEnum(UserRole), nullable=False)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    email_verified: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default=true(), nullable=False
    )
    is_approved: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default=true(), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )


class EmailCode(Base):
    __tablename__ = "email_codes"
    __table_args__ = (UniqueConstraint("user_id", "purpose", name="uq_email_codes_user_purpose"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    purpose: Mapped[str] = mapped_column(String(32), nullable=False)
    code_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    sent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    window_started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    send_count: Mapped[int] = mapped_column(Integer, nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False)


class Section(Base):
    __tablename__ = "sections"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    department: Mapped[str] = mapped_column(String(255), nullable=False)
    subject: Mapped[str] = mapped_column(String(255), nullable=False, default="General")
    semester: Mapped[str] = mapped_column(String(255), nullable=False)
    teacher_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )

    teacher: Mapped["User"] = relationship()


class Student(Base):
    __tablename__ = "students"
    __table_args__ = (
        UniqueConstraint("user_id", "section_id", name="uq_students_user_section"),
        Index("ix_students_section_id", "section_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    roll_number: Mapped[str] = mapped_column(String(50), nullable=False)
    section_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("sections.id", ondelete="CASCADE"), nullable=False
    )
    department: Mapped[str] = mapped_column(String(255), nullable=False)
    semester: Mapped[str] = mapped_column(String(255), nullable=False)
    temporary_password: Mapped[str | None] = mapped_column(EncryptedText, nullable=True)
    linked_account: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default=false(), nullable=False
    )

    user: Mapped["User"] = relationship()
    section: Mapped["Section"] = relationship()


class FlashcardDeck(Base):
    __tablename__ = "flashcard_decks"
    __table_args__ = (Index("ix_flashcard_decks_user_created", "user_id", "created_at"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    source_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    source_text: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )

    cards: Mapped[List["Flashcard"]] = relationship(
        "Flashcard",
        back_populates="deck",
        cascade="all, delete-orphan",
        order_by="Flashcard.order_index",
    )


class Flashcard(Base):
    __tablename__ = "flashcards"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    deck_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("flashcard_decks.id", ondelete="CASCADE"), nullable=False
    )
    question: Mapped[str] = mapped_column(Text, nullable=False)
    answer: Mapped[str] = mapped_column(Text, nullable=False)
    order_index: Mapped[int] = mapped_column(Integer, nullable=False)
    is_mastered: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    deck: Mapped["FlashcardDeck"] = relationship("FlashcardDeck", back_populates="cards")


class Assignment(Base):
    __tablename__ = "assignments"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    instructions: Mapped[str] = mapped_column(Text, nullable=False)
    model_answer: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    total_marks: Mapped[float] = mapped_column(Float, nullable=False)
    section_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("sections.id", ondelete="CASCADE"), nullable=False
    )
    teacher_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    cutoff_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[AssignmentStatus] = mapped_column(
        SQLEnum(AssignmentStatus), default=AssignmentStatus.draft, nullable=False
    )
    archived_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )

    section: Mapped["Section"] = relationship()
    teacher: Mapped["User"] = relationship()
    criteria: Mapped[List["RubricCriterion"]] = relationship(
        "RubricCriterion", back_populates="assignment", cascade="all, delete-orphan"
    )
    brief: Mapped[Optional["AnswerAttachment"]] = relationship(
        "AnswerAttachment",
        back_populates="assignment",
        cascade="all, delete-orphan",
        uselist=False,
    )

    @property
    def section_name(self) -> Optional[str]:
        return self.section.name if self.section is not None else None

    @property
    def section_department(self) -> Optional[str]:
        return self.section.department if self.section is not None else None

    @property
    def section_subject(self) -> Optional[str]:
        return self.section.subject if self.section is not None else None


class AssignmentSubmission(Base):
    __tablename__ = "assignment_submissions"
    __table_args__ = (
        UniqueConstraint("assignment_id", "student_id"),
    )
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    assignment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("assignments.id", ondelete="CASCADE"), nullable=False
    )
    student_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("students.id", ondelete="CASCADE"), nullable=False
    )
    status: Mapped[SubmissionStatus] = mapped_column(
        SQLEnum(SubmissionStatus), default=SubmissionStatus.in_progress, nullable=False
    )
    submitted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    raw_score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    total_score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    is_late: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )

    assignment: Mapped["Assignment"] = relationship()
    student: Mapped["Student"] = relationship()
    attachments: Mapped[List["AnswerAttachment"]] = relationship(
        "AnswerAttachment",
        back_populates="assignment_submission",
        cascade="all, delete-orphan",
        order_by="AnswerAttachment.uploaded_at",
    )
    evaluation: Mapped[Optional["Evaluation"]] = relationship(
        "Evaluation",
        back_populates="assignment_submission",
        cascade="all, delete-orphan",
        uselist=False,
    )

    @property
    def attachment(self) -> Optional["AnswerAttachment"]:
        return self.attachments[0] if self.attachments else None

    @attachment.setter
    def attachment(self, value: Optional["AnswerAttachment"]) -> None:
        self.attachments = [] if value is None else [value]


class Exam(Base):
    __tablename__ = "exams"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    subject: Mapped[str] = mapped_column(String(255), nullable=False)
    exam_type: Mapped[ExamType] = mapped_column(SQLEnum(ExamType), nullable=False)
    section_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("sections.id", ondelete="CASCADE"), nullable=False
    )
    teacher_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    total_marks: Mapped[float] = mapped_column(Float, nullable=False)
    start_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    end_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    status: Mapped[ExamStatus] = mapped_column(
        SQLEnum(ExamStatus), default=ExamStatus.draft, nullable=False
    )
    is_randomized: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    archived_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )

    section: Mapped["Section"] = relationship()
    teacher: Mapped["User"] = relationship()
    questions: Mapped[List["Question"]] = relationship(
        "Question",
        back_populates="exam",
        order_by="Question.order_index",
        cascade="all, delete-orphan",
    )


class Question(Base):
    __tablename__ = "questions"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    exam_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("exams.id", ondelete="CASCADE"), nullable=False
    )
    question_type: Mapped[QuestionType] = mapped_column(SQLEnum(QuestionType), nullable=False)
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    model_answer: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    marks: Mapped[float] = mapped_column(Float, nullable=False)
    difficulty: Mapped[Difficulty] = mapped_column(SQLEnum(Difficulty), nullable=False)
    bloom_level: Mapped[BloomLevel] = mapped_column(SQLEnum(BloomLevel), nullable=False)
    order_index: Mapped[int] = mapped_column(Integer, nullable=False)

    exam: Mapped["Exam"] = relationship("Exam", back_populates="questions")
    options: Mapped[List["MCQOption"]] = relationship(
        "MCQOption",
        back_populates="question",
        cascade="all, delete-orphan",
        order_by="MCQOption.option_order",
    )
    rubrics: Mapped[List["RubricCriterion"]] = relationship(
        "RubricCriterion", back_populates="question", cascade="all, delete-orphan"
    )


class MCQOption(Base):
    __tablename__ = "mcq_options"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    question_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("questions.id", ondelete="CASCADE"), nullable=False
    )
    option_text: Mapped[str] = mapped_column(Text, nullable=False)
    is_correct: Mapped[bool] = mapped_column(Boolean, nullable=False)
    option_order: Mapped[int] = mapped_column(Integer, nullable=False)

    question: Mapped["Question"] = relationship("Question", back_populates="options")


class RubricCriterion(Base):
    __tablename__ = "rubric_criteria"
    __table_args__ = (
        CheckConstraint(
            "(question_id IS NOT NULL AND assignment_id IS NULL) OR "
            "(question_id IS NULL AND assignment_id IS NOT NULL)",
            name="ck_rubric_criteria_one_parent",
        ),
    )
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    question_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid, ForeignKey("questions.id", ondelete="CASCADE"), nullable=True
    )
    assignment_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid, ForeignKey("assignments.id", ondelete="CASCADE"), nullable=True
    )
    criterion_name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    keywords: Mapped[str] = mapped_column(Text, nullable=False)
    marks: Mapped[float] = mapped_column(Float, nullable=False)
    weight: Mapped[float] = mapped_column(Float, nullable=False)

    question: Mapped[Optional["Question"]] = relationship("Question", back_populates="rubrics")
    assignment: Mapped[Optional["Assignment"]] = relationship("Assignment", back_populates="criteria")


class Submission(Base):
    __tablename__ = "submissions"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    exam_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("exams.id", ondelete="CASCADE"), nullable=False
    )
    student_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("students.id", ondelete="CASCADE"), nullable=False
    )
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )
    submitted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[SubmissionStatus] = mapped_column(
        SQLEnum(SubmissionStatus), default=SubmissionStatus.in_progress, nullable=False
    )
    total_score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    ip_address: Mapped[Optional[str]] = mapped_column(String(45), nullable=True)
    browser_info: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    device_info: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    warning_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)

    exam: Mapped["Exam"] = relationship()
    student: Mapped["Student"] = relationship()
    answers: Mapped[List["StudentAnswer"]] = relationship(
        "StudentAnswer", back_populates="submission", cascade="all, delete-orphan"
    )
    evaluations: Mapped[List["Evaluation"]] = relationship(
        "Evaluation", back_populates="submission", cascade="all, delete-orphan"
    )
    cheating_logs: Mapped[List["CheatingLog"]] = relationship(
        "CheatingLog", back_populates="submission", cascade="all, delete-orphan"
    )


class StudentAnswer(Base):
    __tablename__ = "student_answers"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    submission_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("submissions.id", ondelete="CASCADE"), nullable=False
    )
    question_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("questions.id", ondelete="CASCADE"), nullable=False
    )
    answer_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    selected_option_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid, ForeignKey("mcq_options.id", ondelete="SET NULL"), nullable=True
    )
    saved_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )

    submission: Mapped["Submission"] = relationship("Submission", back_populates="answers")
    question: Mapped["Question"] = relationship()
    selected_option: Mapped[Optional["MCQOption"]] = relationship()
    attachment: Mapped[Optional["AnswerAttachment"]] = relationship(
        "AnswerAttachment",
        back_populates="answer",
        cascade="all, delete-orphan",
        uselist=False,
    )


class AnswerAttachment(Base):
    """A document a student submitted in place of (or alongside) typed text.

    The original bytes live in `content`, which is deferred: an attachment row
    is queried for its metadata far more often than for its payload, and a
    plain select must not drag megabytes into memory.

    `extracted_text` is filled at upload time, not at grading time, so the
    student learns immediately that their scan has no text layer and a
    re-grade never re-parses.
    """

    __tablename__ = "answer_attachments"
    __table_args__ = (
        CheckConstraint(
            "(CASE WHEN answer_id IS NOT NULL THEN 1 ELSE 0 END + "
            "CASE WHEN assignment_submission_id IS NOT NULL THEN 1 ELSE 0 END + "
            "CASE WHEN assignment_id IS NOT NULL THEN 1 ELSE 0 END) = 1",
            name="ck_answer_attachments_one_parent",
        ),
        Index(
            "ix_answer_attachments_assignment_submission_id",
            "assignment_submission_id",
        ),
    )
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    answer_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid,
        ForeignKey("student_answers.id", ondelete="CASCADE"),
        unique=True,
        nullable=True,
    )
    assignment_submission_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid,
        ForeignKey("assignment_submissions.id", ondelete="CASCADE"),
        nullable=True,
    )
    assignment_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid,
        ForeignKey("assignments.id", ondelete="CASCADE"),
        unique=True,
        nullable=True,
    )
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    content_type: Mapped[str] = mapped_column(String(128), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    content: Mapped[bytes] = deferred(mapped_column(LargeBinary, nullable=False))
    extracted_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    extraction_status: Mapped[ExtractionStatus] = mapped_column(
        SQLEnum(ExtractionStatus), nullable=False
    )
    extraction_error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    word_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    quality_flag: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    uploaded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )

    answer: Mapped[Optional["StudentAnswer"]] = relationship(
        "StudentAnswer", back_populates="attachment"
    )
    assignment_submission: Mapped[Optional["AssignmentSubmission"]] = relationship(
        "AssignmentSubmission", back_populates="attachments"
    )
    assignment: Mapped[Optional["Assignment"]] = relationship(
        "Assignment", back_populates="brief"
    )


class Evaluation(Base):
    """One grading pass over a submission.

    `submission_id` is unique: the service also guards against a second pass,
    but that guard is a read-then-write and two concurrent tasks could both
    clear it. The constraint is what makes one-evaluation-per-submission hold.
    """

    __tablename__ = "evaluations"
    __table_args__ = (
        CheckConstraint(
            "(submission_id IS NOT NULL AND assignment_submission_id IS NULL) OR "
            "(submission_id IS NULL AND assignment_submission_id IS NOT NULL)",
            name="ck_evaluations_one_parent",
        ),
    )
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    submission_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid,
        ForeignKey("submissions.id", ondelete="CASCADE"),
        unique=True,
        nullable=True,
    )
    assignment_submission_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid,
        ForeignKey("assignment_submissions.id", ondelete="CASCADE"),
        unique=True,
        nullable=True,
    )
    # Set when the pipeline could not grade something properly -- a subjective
    # question with no rubric criteria, say. Surfaces to the teacher instead of
    # quietly recording a zero.
    needs_review: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="0", nullable=False
    )
    review_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    evaluated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )
    total_score: Mapped[float] = mapped_column(Float, nullable=False)
    is_overridden: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    override_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    override_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    ragas_metrics: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)

    submission: Mapped[Optional["Submission"]] = relationship("Submission", back_populates="evaluations")
    assignment_submission: Mapped[Optional["AssignmentSubmission"]] = relationship(
        "AssignmentSubmission", back_populates="evaluation"
    )
    override_user: Mapped[Optional["User"]] = relationship()
    criterion_scores: Mapped[List["CriterionScore"]] = relationship(
        "CriterionScore", back_populates="evaluation", cascade="all, delete-orphan"
    )
    mcq_results: Mapped[List["MCQResult"]] = relationship(
        "MCQResult", back_populates="evaluation", cascade="all, delete-orphan"
    )


class CriterionScore(Base):
    __tablename__ = "criterion_scores"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    evaluation_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("evaluations.id", ondelete="CASCADE"), nullable=False
    )
    criterion_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("rubric_criteria.id", ondelete="CASCADE"), nullable=False
    )
    score: Mapped[float] = mapped_column(Float, nullable=False)
    feedback: Mapped[str] = mapped_column(Text, nullable=False)
    similarity_score: Mapped[float] = mapped_column(Float, nullable=False)

    evaluation: Mapped["Evaluation"] = relationship("Evaluation", back_populates="criterion_scores")
    criterion: Mapped["RubricCriterion"] = relationship()


class MCQResult(Base):
    __tablename__ = "mcq_results"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    evaluation_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("evaluations.id", ondelete="CASCADE"), nullable=False
    )
    question_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("questions.id", ondelete="CASCADE"), nullable=False
    )
    is_correct: Mapped[bool] = mapped_column(Boolean, nullable=False)
    similarity_score: Mapped[float] = mapped_column(Float, nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)

    evaluation: Mapped["Evaluation"] = relationship("Evaluation", back_populates="mcq_results")
    question: Mapped["Question"] = relationship()


class CheatingLog(Base):
    __tablename__ = "cheating_logs"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    submission_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("submissions.id", ondelete="CASCADE"), nullable=False
    )
    event_type: Mapped[str] = mapped_column(String(50), nullable=False)
    event_data: Mapped[str] = mapped_column(Text, nullable=False)
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )
    warning_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    submission: Mapped["Submission"] = relationship("Submission", back_populates="cheating_logs")
