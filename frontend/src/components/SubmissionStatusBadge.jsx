import { Badge } from "./ui";

const STATUS = {
  in_progress: { label: "In Progress", tone: "warning" },
  submitted: { label: "Submitted", tone: "info" },
  evaluated: { label: "Evaluated", tone: "success" },
  grading_failed: { label: "Grading Failed", tone: "danger" },
};

export const statusLabel = (status) => (STATUS[status] || STATUS.submitted).label;

const STUDENT_STATUS = {
  provisional: { label: "Provisional", tone: "warning" },
  evaluated: { label: "Confirmed", tone: "success" },
};

const SubmissionStatusBadge = ({ status, needsReview = false, title, forStudent = false, provisional = false }) => {
  const studentStatus = forStudent && STUDENT_STATUS[provisional ? "provisional" : status];
  const s = studentStatus || STATUS[status] || STATUS.submitted;
  const review = needsReview && status === "evaluated";
  const resolved = review ? { label: "Needs Review", tone: "warning" } : s;

  return (
    <Badge
      tone={resolved.tone}
      title={
        title ||
        (status === "grading_failed"
          ? "Auto-grading didn't finish. Your teacher can grade this manually."
          : review
            ? "Needs a quick teacher review."
            : undefined)
      }
    >
      {resolved.label}
    </Badge>
  );
};

export default SubmissionStatusBadge;
