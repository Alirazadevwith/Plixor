"""Everything a user reads when something goes wrong.

One place, so the voice stays consistent and nothing from inside the system
reaches a student or teacher. The rules this copy follows:

  - Say what happened in the reader's terms, not the system's.
  - Say what they can do next, when there is something to do.
  - Never name a file format library, a provider, a setting, a status code or
    an exception. Those belong in the logs, which is where an operator looks.
  - No apology theatre and no exclamation marks. A calm, specific sentence
    reads as competence; "Oops! Something went wrong :(" does not.

Technical detail is not discarded -- it is logged. The reader simply is not
the right audience for it.
"""


class Messages:
    # --- signing in ---
    INVALID_CREDENTIALS = "Incorrect email or password."
    SESSION_EXPIRED = "Your session has ended. Please sign in again."
    ACCOUNT_INACTIVE = "Your account is disabled. Please contact your administrator."
    PENDING_APPROVAL = "Your teacher account is waiting for an administrator to approve it."
    EMAIL_NOT_VERIFIED = "Please verify your email with the code we sent you."
    CODE_INVALID = "That code is wrong or has expired. Please request a new one."
    CODE_RESENT = "If this account needs a code, we have sent one. Check your inbox and spam folder."
    RESET_SENT = "If an account exists for that email, we have sent a reset code."
    PASSWORD_RESET_DONE = "Your password has been changed. You can sign in now."
    EMAIL_SEND_FAILED = "We couldn't send the email. Please try again."
    EMAIL_UNAVAILABLE = "Email isn't available right now. Please contact support."
    EMAIL_TAKEN = "An account with this email already exists."
    CURRENT_PASSWORD_INCORRECT = "Your current password is incorrect."

    # --- permissions ---
    NO_ACCESS = "You don't have access to this."
    NO_ACCESS_EXAM = "This exam belongs to another teacher."
    NO_ACCESS_SECTION = "This section belongs to another teacher."
    NO_ACCESS_ASSIGNMENT = "This assignment belongs to another teacher."
    TEACHER_ONLY = "Only teachers can do this."
    ADMIN_ONLY = "Only administrators can do this."
    STUDENT_ONLY = "Only students can do this."
    NO_STUDENT_RECORD = (
        "You're not in a class section yet. Please contact your teacher."
    )

    # --- things that are not there ---
    EXAM_NOT_FOUND = "This exam is no longer available."
    ASSIGNMENT_NOT_FOUND = "This assignment is no longer available."
    SECTION_NOT_FOUND = "This section is no longer available."
    QUESTION_NOT_FOUND = "This question is no longer part of the exam."
    RUBRIC_CHANGED = "This rubric has changed. Reload the exam and try again."
    SUBMISSION_NOT_FOUND = "This submission is no longer available."
    STUDENT_NOT_IN_SECTION = "This student is not in this section."
    STUDENT_ALREADY_IN_SECTION = "This student is already enrolled in this section."
    STUDENT_PASSWORD_REQUIRED = "Set a password for a new student account."
    USER_NOT_FOUND = "This user account is no longer available."
    CANNOT_MODIFY_SELF = "You cannot deactivate or demote your own admin account."
    CANNOT_DELETE_SELF = "You cannot delete your own admin account."
    NO_RESULT_YET = "This exam has not been graded yet."
    NOTHING_TO_APPROVE = "There is no finished result waiting for approval."
    NO_ATTACHMENT = "No document was attached to this answer."
    OWN_PASSWORD = (
        "This student manages their own password. "
        "They can use Forgot password on the sign-in page."
    )
    FLASHCARD_DECK_NOT_FOUND = "This flashcard deck is no longer available."
    FLASHCARD_NOT_FOUND = "This flashcard is no longer available."

    # --- sitting an exam ---
    EXAM_NOT_ACTIVE = "This exam is not open."
    EXAM_WINDOW_CLOSED = "This exam has closed."
    TIME_EXPIRED = "Your time for this exam has run out, so this answer was not saved."
    EXAM_WRONG_SECTION = "This exam was not set for your class."
    ALREADY_SUBMITTED = "You have already handed in this exam."
    NOT_IN_PROGRESS = "This exam is no longer open for changes."
    NOT_SUBMITTED_YET = "This exam has not been handed in yet."

    # --- building an exam ---
    EXAM_HAS_NO_QUESTIONS = "Add at least one question before publishing."
    RUBRIC_NEEDS_MODEL_ANSWER = "Add a model answer first to generate a rubric."
    ASSIGNMENT_NEEDS_INSTRUCTIONS = "Add task instructions before publishing."
    ASSIGNMENT_NEEDS_CRITERIA = (
        "Add at least one marking criterion worth more than 0 marks."
    )
    ASSIGNMENT_LOCKED_ONCE_ACTIVE = (
        "This assignment is already open, so instructions and total marks are locked."
    )
    ASSIGNMENT_RUBRIC_LOCKED = (
        "Submissions are already graded, so criteria and marks are locked."
    )
    ASSIGNMENT_NOT_OPEN = "This assignment is not open."
    ASSIGNMENT_CLOSED_FOR_SUBMISSIONS = (
        "This assignment is closed and no longer accepting work."
    )
    ASSIGNMENT_ALREADY_TURNED_IN = "You have already turned in this assignment."
    ASSIGNMENT_NEEDS_DOCUMENT = "Attach a document before turning in."
    NO_ASSIGNMENT_DOCUMENT = "No document is attached to this assignment."
    NO_ASSIGNMENT_FILE = "This assignment has no file to download."
    ASSIGNMENT_FILE_UNREADABLE = (
        "We couldn't open this file. Please save it again and re-upload."
    )
    ALREADY_GRADED = (
        "This submission is already graded. Edit the score directly instead."
    )
    SCORE_EXCEEDS_EXAM_TOTAL = "The score cannot exceed the total marks for this exam."

    # --- uploads ---
    FLASHCARD_TOO_SHORT = "Please upload notes with at least 20 words."
    UPLOAD_EMPTY = "This file is empty. Please check it and try again."
    UPLOAD = {
        "no_text": (
            "No readable text found. Upload a text-based PDF, DOCX, PPTX, notebook, or text/code file."
        ),
        "unsupported": (
            "Unsupported file type. Use PDF, DOCX, PPTX, notebook (.ipynb), or UTF-8 text/source code. Save older .doc or .ppt files as DOCX or PPTX first."
        ),
        "too_large": "File is too large. Upload a smaller file.",
        "failed": "We couldn't open this file. Please save it again and re-upload.",
        "low_quality": (
            "This file is hard to read. Please upload a clearer version."
        ),
        "insufficient_text": "Not enough text to grade. Upload a longer answer.",
        "encrypted": (
            "This file is password-protected. Remove the password and try again."
        ),
    }

    # --- grading ---
    GRADING_UNAVAILABLE = "Grading isn't available right now. Please try again shortly."
    GENERATION_UNAVAILABLE = (
        "We couldn't create this right now. Please try again shortly."
    )
    GRADING_NOT_CONFIGURED = (
        "This feature isn't available yet. Please contact your administrator."
    )
    GENERATION_NOT_CONFIGURED = (
        "AI question generation is not configured. Contact your administrator."
    )
    GRADING_MODEL_UNAVAILABLE = (
        "This feature isn't available right now. Please contact your administrator."
    )
    GENERATION_MODEL_UNAVAILABLE = (
        "AI question generation is misconfigured. Contact your administrator."
    )
    GRADING_BUSY = "We're busy right now. Please try again in a few minutes."
    QUESTION_NOT_ASSESSED = "Part of this submission needs review by your teacher."

    READY_NO_QUESTIONS = "Add at least one question."
    READY_NEEDS_OPTIONS = "Add at least two options."
    READY_NO_CORRECT_OPTION = "Mark the correct option."
    READY_MANY_CORRECT_OPTIONS = "Keep only one option marked correct."
    READY_NO_RUBRIC = "Add a rubric so this answer can be graded."
    EXAM_END_TIME = "End time must be exactly the start time plus the duration."

    # --- last resort ---
    UNEXPECTED = "Something went wrong. Please try again."


def exam_marks_mismatch(question_total: float, exam_total: float) -> str:
    return (
        f"The questions add up to {question_total:g} marks but the exam is worth "
        f"{exam_total:g}. Change the question marks or the exam total so they match."
    )


def readiness_marks_mismatch(question_total: float, exam_total: float) -> str:
    return f"Questions add up to {question_total:g} marks, but the exam is worth {exam_total:g}."


def upload_message(status_value: str) -> str:
    """Plain-language copy for a failed document extraction."""
    return Messages.UPLOAD.get(status_value, Messages.UPLOAD["failed"])


def upload_too_large(limit_bytes: int) -> str:
    """Kept as a builder rather than a template string: a half-formatted
    message is the kind of thing that reaches a user by accident."""
    return f"That file is too large. The limit is {limit_bytes // (1024 * 1024)} MB."


def upload_insufficient_text(word_count: int, minimum: int) -> str:
    return (
        f"This submission has only {word_count} words. Please upload at "
        f"least {minimum} words."
    )
