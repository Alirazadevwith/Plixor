import uuid
from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field, model_validator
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


class SafeResponseModel(BaseModel):
    model_config = ConfigDict(from_attributes=True, protected_namespaces=())

    @model_validator(mode="before")
    @classmethod
    def prevent_lazy_loading(cls, data):
        if hasattr(data, "_sa_instance_state"):
            from sqlalchemy import inspect
            state = inspect(data)
            result = {}
            for field_name in cls.model_fields.keys():
                if field_name in state.unloaded:
                    continue
                try:
                    result[field_name] = getattr(data, field_name)
                except AttributeError:
                    continue
            return result
        return data


class UserRegister(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    role: Literal[UserRole.teacher, UserRole.student]
    full_name: str = Field(min_length=1)


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserResponse(SafeResponseModel):
    id: uuid.UUID
    email: EmailStr
    role: UserRole
    full_name: str
    is_active: bool
    is_approved: bool = True
    created_at: datetime


class RegisterResponse(UserResponse):
    verification_required: bool = False


class EmailRequest(BaseModel):
    email: EmailStr


class VerifyEmailRequest(EmailRequest):
    code: str = Field(pattern=r"^\d{6}$")


class ResetPasswordRequest(VerifyEmailRequest):
    password: str = Field(min_length=6)


class MessageResponse(BaseModel):
    message: str


class UserUpdate(BaseModel):
    email: Optional[EmailStr] = None
    password: Optional[str] = Field(default=None, min_length=6)
    current_password: Optional[str] = None
    full_name: Optional[str] = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    user: UserResponse


class SectionCreate(BaseModel):
    name: str = Field(min_length=1)
    department: str = Field(min_length=1)
    subject: str = Field(min_length=1)
    semester: str = Field(min_length=1)


class SectionResponse(SafeResponseModel):
    id: uuid.UUID
    name: str
    department: str
    subject: str
    semester: str
    teacher_id: uuid.UUID
    created_at: datetime


class StudentCreate(BaseModel):
    email: EmailStr
    password: Optional[str] = Field(default=None, min_length=6)
    full_name: str = Field(min_length=1)
    roll_number: str = Field(min_length=1)
    department: str = Field(min_length=1)
    semester: str = Field(min_length=1)


class StudentSummaryResponse(SafeResponseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    roll_number: str
    section_id: uuid.UUID
    department: str
    semester: str
    user: Optional[UserResponse] = None


class StudentResponse(StudentSummaryResponse):
    temporary_password: Optional[str] = None
    linked_account: bool = False
    average_score: Optional[float] = None


class MCQOptionCreate(BaseModel):
    option_text: str = Field(min_length=1)
    is_correct: bool
    option_order: int


class MCQOptionResponse(SafeResponseModel):
    id: uuid.UUID
    option_text: str
    is_correct: bool
    option_order: int


class RubricCriterionCreate(BaseModel):
    criterion_name: str = Field(min_length=1)
    description: str = Field(min_length=1)
    keywords: str = Field(min_length=1)
    marks: float = Field(gt=0)
    weight: float = Field(gt=0, le=1)


class RubricCriterionResponse(SafeResponseModel):
    id: uuid.UUID
    criterion_name: str
    description: str
    keywords: str
    marks: float
    weight: float


class QuestionCreate(BaseModel):
    model_config = ConfigDict(protected_namespaces=())
    question_type: QuestionType
    question_text: str = Field(min_length=1)
    model_answer: Optional[str] = None
    marks: float = Field(gt=0)
    difficulty: Difficulty
    bloom_level: BloomLevel
    order_index: int
    options: Optional[List[MCQOptionCreate]] = None
    rubrics: Optional[List[RubricCriterionCreate]] = None


class RubricCriterionEdit(BaseModel):
    id: uuid.UUID
    criterion_name: str = Field(min_length=1)
    description: str = Field(min_length=1)
    keywords: str = Field(min_length=1)
    marks: float = Field(gt=0)


class QuestionEdit(BaseModel):
    model_config = ConfigDict(protected_namespaces=())
    question_text: str = Field(min_length=1)
    model_answer: Optional[str] = None
    marks: float = Field(gt=0)
    rubrics: List[RubricCriterionEdit] = Field(default_factory=list)


class QuestionResponse(SafeResponseModel):
    model_config = ConfigDict(from_attributes=True, protected_namespaces=())
    id: uuid.UUID
    exam_id: uuid.UUID
    question_type: QuestionType
    question_text: str
    model_answer: Optional[str] = None
    marks: float
    difficulty: Difficulty
    bloom_level: BloomLevel
    order_index: int
    options: List[MCQOptionResponse] = []
    rubrics: List[RubricCriterionResponse] = []


class FlashcardMasteryUpdate(BaseModel):
    is_mastered: bool


class ExamCreate(BaseModel):
    title: str = Field(min_length=1)
    subject: str = Field(min_length=1)
    exam_type: ExamType
    section_id: uuid.UUID
    duration_minutes: int = Field(gt=0)
    total_marks: float = Field(gt=0)
    start_time: datetime
    end_time: datetime
    is_randomized: bool = False


class ExamProblem(BaseModel):
    question_id: Optional[uuid.UUID] = None
    message: str


class ExamReadiness(BaseModel):
    ready: bool
    problems: List[ExamProblem]


class ExamResponse(SafeResponseModel):
    id: uuid.UUID
    title: str
    subject: str
    exam_type: ExamType
    section_id: uuid.UUID
    teacher_id: uuid.UUID
    duration_minutes: int
    total_marks: float
    start_time: datetime
    end_time: datetime
    status: ExamStatus
    is_randomized: bool
    archived_at: Optional[datetime] = None
    created_at: datetime


class AssignmentCriterionIn(BaseModel):
    criterion_name: str = Field(min_length=1)
    description: str = Field(min_length=1)
    keywords: str = Field(min_length=1)
    marks: float = Field(gt=0)
    weight: float = Field(gt=0, le=1)


class AssignmentCriteriaReplace(BaseModel):
    criteria: List[AssignmentCriterionIn]


class AssignmentCriterionTextEdit(BaseModel):
    id: uuid.UUID
    criterion_name: Optional[str] = Field(default=None, min_length=1)
    description: Optional[str] = Field(default=None, min_length=1)


class AssignmentCriteriaTextEdit(BaseModel):
    edits: List[AssignmentCriterionTextEdit]


class AssignmentCreate(BaseModel):
    model_config = ConfigDict(protected_namespaces=())
    title: str = Field(min_length=1)
    instructions: str = Field(min_length=1)
    model_answer: Optional[str] = None
    total_marks: float = Field(gt=0)
    section_id: uuid.UUID
    due_at: datetime
    cutoff_at: Optional[datetime] = None

    @model_validator(mode="after")
    def cutoff_not_before_due(self):
        if self.cutoff_at is not None and self.cutoff_at < self.due_at:
            raise ValueError("The closing date cannot be before the due date.")
        return self


class AssignmentResponse(SafeResponseModel):
    model_config = ConfigDict(from_attributes=True, protected_namespaces=())
    id: uuid.UUID
    title: str
    instructions: str
    model_answer: Optional[str] = None
    total_marks: float
    section_id: uuid.UUID
    teacher_id: uuid.UUID
    due_at: datetime
    cutoff_at: Optional[datetime] = None
    status: AssignmentStatus
    created_at: datetime
    section_name: Optional[str] = None
    section_department: Optional[str] = None
    section_subject: Optional[str] = None
    criteria: List[RubricCriterionResponse] = []
    brief: Optional["AssignmentFileResponse"] = None


class AssignmentFileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    filename: str
    content_type: str
    size_bytes: int
    uploaded_at: datetime


class AssignmentPublishResponse(BaseModel):
    id: uuid.UUID
    status: AssignmentStatus
    warnings: List[str] = []


class AssignmentDocumentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    filename: str
    content_type: str
    size_bytes: int
    extraction_status: ExtractionStatus
    extraction_error: Optional[str] = None
    word_count: int
    quality_flag: Optional[str] = None
    extracted_text: Optional[str] = None
    uploaded_at: datetime


class AssignmentSubmissionResponse(SafeResponseModel):
    id: uuid.UUID
    assignment_id: uuid.UUID
    student_id: uuid.UUID
    status: SubmissionStatus
    submitted_at: Optional[datetime] = None
    raw_score: Optional[float] = None
    total_score: Optional[float] = None
    is_late: bool
    created_at: datetime
    document: Optional[AssignmentDocumentResponse] = None
    documents: List[AssignmentDocumentResponse] = Field(default_factory=list)


class AssignmentRosterRow(BaseModel):
    student_id: uuid.UUID
    roll_number: str
    full_name: str
    state: str
    is_late: bool
    raw_score: Optional[float] = None
    total_score: Optional[float] = None
    word_count: Optional[int] = None
    document_count: int = 0
    needs_review: bool = False
    submission_id: Optional[uuid.UUID] = None


class AssignmentRegradeAllResponse(BaseModel):
    scheduled: int


class StudentAssignmentResultRow(BaseModel):
    id: uuid.UUID
    assignment_id: uuid.UUID
    status: SubmissionStatus
    submitted_at: Optional[datetime] = None
    total_score: Optional[float] = None
    assignment: dict


class StudentAssignmentListRow(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    title: str
    total_marks: float
    due_at: datetime
    cutoff_at: Optional[datetime] = None
    status: AssignmentStatus
    state: str
    is_late: bool = False
    total_score: Optional[float] = None
    section_id: uuid.UUID
    section_name: Optional[str] = None
    section_department: Optional[str] = None
    section_subject: Optional[str] = None


class StudentAnswerSave(BaseModel):
    question_id: uuid.UUID
    answer_text: Optional[str] = None
    selected_option_id: Optional[uuid.UUID] = None


class AttachmentResponse(BaseModel):
    """What the student and teacher are told about an uploaded document.

    Deliberately omits `extracted_text` and the bytes. The text is grading
    input; echoing it back would let a client read a parsed copy of a field
    it is not otherwise entitled to.
    """

    model_config = ConfigDict(from_attributes=True)

    filename: str
    content_type: str
    size_bytes: int
    extraction_status: ExtractionStatus
    extraction_error: Optional[str] = None
    extracted_char_count: int = 0
    word_count: int = 0
    quality_flag: Optional[str] = None
    uploaded_at: datetime

    @model_validator(mode="before")
    @classmethod
    def derive_char_count(cls, data):
        if hasattr(data, "extracted_text"):
            return {
                "filename": data.filename,
                "content_type": data.content_type,
                "size_bytes": data.size_bytes,
                "extraction_status": data.extraction_status,
                "extraction_error": data.extraction_error,
                "extracted_char_count": len(data.extracted_text or ""),
                "word_count": data.word_count,
                "quality_flag": data.quality_flag,
                "uploaded_at": data.uploaded_at,
            }
        return data


class StudentAnswerResponse(SafeResponseModel):
    id: uuid.UUID
    question_id: uuid.UUID
    answer_text: Optional[str] = None
    selected_option_id: Optional[uuid.UUID] = None
    saved_at: datetime
    attachment: Optional[AttachmentResponse] = None


class ExtractedAnswerTextResponse(BaseModel):
    extracted_text: str


class SubmissionResponse(SafeResponseModel):
    id: uuid.UUID
    exam_id: uuid.UUID
    student_id: uuid.UUID
    started_at: datetime
    submitted_at: Optional[datetime] = None
    status: SubmissionStatus
    total_score: Optional[float] = None
    awaiting_review: bool = False
    warning_count: int = 0
    student: Optional[StudentSummaryResponse] = None
    answers: List[StudentAnswerResponse] = []
    exam: Optional[ExamResponse] = None


class SubmissionStartResponse(BaseModel):
    submission_id: uuid.UUID
    started_at: datetime
    expires_at: datetime
    status: SubmissionStatus


class SubmissionSubmit(BaseModel):
    browser_info: Optional[str] = None
    device_info: Optional[str] = None
    ip_address: Optional[str] = None


class CheatingLogCreate(BaseModel):
    event_type: str = Field(min_length=1)
    event_data: str = Field(min_length=1)


class CheatingLogResponse(SafeResponseModel):
    id: uuid.UUID
    submission_id: uuid.UUID
    event_type: str
    event_data: str
    timestamp: datetime
    warning_count: int


class CheatingLogEventResponse(BaseModel):
    warning_count: int
    auto_submitted: bool


class CriterionScoreResponse(SafeResponseModel):
    id: uuid.UUID
    criterion_id: uuid.UUID
    score: float
    feedback: str
    similarity_score: float


class AssignmentEvaluationResponse(SafeResponseModel):
    id: uuid.UUID
    assignment_submission_id: uuid.UUID
    evaluated_at: datetime
    total_score: float
    needs_review: bool = False
    review_reason: Optional[str] = None
    is_overridden: bool
    override_by: Optional[uuid.UUID] = None
    override_reason: Optional[str] = None
    criterion_scores: List[CriterionScoreResponse] = []


class MCQResultResponse(SafeResponseModel):
    id: uuid.UUID
    question_id: uuid.UUID
    is_correct: bool
    similarity_score: float
    explanation: str


class EvaluationResponse(SafeResponseModel):
    id: uuid.UUID
    submission_id: uuid.UUID
    evaluated_at: datetime
    total_score: float
    needs_review: bool = False
    review_reason: Optional[str] = None
    is_overridden: bool
    override_by: Optional[uuid.UUID] = None
    override_reason: Optional[str] = None
    ragas_metrics: Optional[dict] = None
    criterion_scores: List[CriterionScoreResponse] = []
    mcq_results: List[MCQResultResponse] = []


class CriterionScoreOverride(BaseModel):
    criterion_id: uuid.UUID
    score: float = Field(ge=0)


class OverrideRequest(BaseModel):
    total_score: float = Field(ge=0)
    override_reason: str = Field(min_length=1)
    criterion_scores: List[CriterionScoreOverride] = []
