from models.enums import SubmissionStatus


def is_provisional(submission) -> bool:
    return submission.status == SubmissionStatus.submitted and submission.total_score is not None


def is_released(submission) -> bool:
    return submission.status == SubmissionStatus.evaluated or is_provisional(submission)
