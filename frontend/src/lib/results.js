export const isProvisional = (submission) =>
  submission?.status === "submitted" && submission.total_score != null;

export const isAwaitingMarks = (submission) =>
  submission?.status === "submitted" && submission.total_score == null;
