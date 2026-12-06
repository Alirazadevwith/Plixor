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
    INVALID_CREDENTIALS = "The email address or password is incorrect."
    SESSION_EXPIRED = "Your session has ended. Please sign in again."
    ACCOUNT_INACTIVE = "This account has been deactivated. Please contact your administrator."
    EMAIL_TAKEN = "An account with that email address already exists."

    # --- permissions ---
    NO_ACCESS = "You do not have permission to view this."
    NO_ACCESS_EXAM = "This exam belongs to another teacher."
    NO_ACCESS_SECTION = "This section belongs to another teacher."
    NO_ACCESS_ASSIGNMENT = "This assignment belongs to another teacher."
    TEACHER_ONLY = "Only teachers can do this."
    ADMIN_ONLY = "Only administrators can do this."
    STUDENT_ONLY = "Only students can do this."
    NO_STUDENT_RECORD = "Your student record has not been set up yet. Please contact your teacher."

    # --- things that are not there ---
    EXAM_NOT_FOUND = "This exam is no longer available."
    ASSIGNMENT_NOT_FOUND = "This assignment is no longer available."
    SECTION_NOT_FOUND = "This section is no longer available."
    QUESTION_NOT_FOUND = "This question is no longer part of the exam."
    SUBMISSION_NOT_FOUND = "This submission is no longer available."
    STUDENT_NOT_IN_SECTION = "This student is not in this section."
    NO_RESULT_YET = "This exam has not been graded yet."
    NO_ATTACHMENT = "No document was attached to this answer."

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
    RUBRIC_NEEDS_MODEL_ANSWER = (
        "Add a model answer to this question first. The rubric is written from it."
    )
    ASSIGNMENT_NEEDS_INSTRUCTIONS = (
        "Add instructions describing the task before publishing."
    )
    ASSIGNMENT_NEEDS_CRITERIA = (
        "Add at least one marking criterion worth more than zero marks. "
        "Without one, every submission would score nothing."
    )
    ASSIGNMENT_LOCKED_ONCE_ACTIVE = (
        "This assignment is already open to students, so the task and its "
        "total marks can no longer be changed."
    )
    ASSIGNMENT_RUBRIC_LOCKED = (
        "Work has already been marked against this rubric, so its criteria "
        "and marks can no longer be changed. You can still reword a "
        "criterion, or change an individual result."
    )
    ASSIGNMENT_NOT_OPEN = "This assignment is not open."
    ASSIGNMENT_CLOSED_FOR_SUBMISSIONS = (
        "This assignment has closed and is no longer accepting work."
    )
    ASSIGNMENT_ALREADY_TURNED_IN = "You have already turned in this assignment."
    ASSIGNMENT_NEEDS_DOCUMENT = (
        "Attach your document before turning this assignment in."
    )
    NO_ASSIGNMENT_DOCUMENT = "No document has been attached to this assignment yet."
    NO_ASSIGNMENT_FILE = "This assignment has no file to download."
    ASSIGNMENT_FILE_UNREADABLE = (
        "This file could not be opened, so students would not be able to read "
        "it either. Try saving it again and re-uploading."
    )
    ALREADY_GRADED = (
        "This submission has already been graded. Change the score directly "
        "instead of grading it again."
    )

    # --- uploads ---
    UPLOAD_EMPTY = "That file is empty. Please check it and upload it again."
    UPLOAD = {
        "no_text": (
            "No text could be read from this file. If it is a scan or a photo, "
            "the words are stored as an image. Please upload a version with "
            "selectable text."
        ),
        "unsupported": (
            "This file type cannot be read. Please upload a PDF, a Word document "
            "or a plain text file."
        ),
        "too_large": "That file is too large to read. Please upload a smaller version.",
        "failed": (
            "This file could not be opened. It may be damaged. Try saving it "
            "again and re-uploading."
        ),
        "low_quality": (
            "The text in this file could not be read reliably, so it cannot be "
            "graded accurately. Please upload a clean, selectable-text version."
        ),
        "insufficient_text": (
            "Not enough text could be read from this file to grade it. Please "
            "upload a longer answer."
        ),
        "encrypted": (
            "This document is password protected. Please remove the password "
            "and upload it again."
        ),
    }

    # --- grading ---
    GRADING_UNAVAILABLE = (
        "Automatic grading is unavailable at the moment. Nothing has been "
        "scored. You can try again shortly, or enter the score yourself."
    )
    GRADING_NOT_CONFIGURED = (
        "Automatic grading has not been set up for this site yet. Please "
        "contact your administrator."
    )
    GRADING_MODEL_UNAVAILABLE = (
        "Automatic grading is unavailable because it has not been set up "
        "correctly. Please contact your administrator."
    )
    GRADING_BUSY = (
        "Automatic grading is busy at the moment. Please try again in a few minutes."
    )
    QUESTION_NOT_ASSESSED = (
        "Part of this submission could not be marked automatically and needs "
        "your review."
    )

    # --- last resort ---
    UNEXPECTED = (
        "Something went wrong at our end. Please try again. If it keeps "
        "happening, contact your administrator."
    )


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
