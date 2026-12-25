import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Check,
  ChevronLeft,
  Clock,
  Download,
  FileText,
  Info,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  X,
} from "lucide-react";
import { useApp } from "../hooks/useApp";
import api from "../api/api";
import SubmissionStatusBadge from "../components/SubmissionStatusBadge";
import ErrorNotice from "../components/ErrorNotice";
import { focusFirstInvalid } from "../components/FieldError";
import friendlyError from "../lib/errors";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  LoadingState,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from "../components/ui";

const EXTRACTION_NOTE = {
  ok: null,
  no_text:
    "No text could be read from this document, so it contributed nothing to the score.",
  unsupported:
    "This file type could not be read, so it contributed nothing to the score.",
  too_large:
    "This file was too large to read, so it contributed nothing to the score.",
  failed:
    "This document could not be opened, so it contributed nothing to the score.",
};

const AttachedDocument = ({ attachment, submissionId, questionId }) => {
  const [downloading, setDownloading] = useState(false);
  const note = EXTRACTION_NOTE[attachment.extraction_status];

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const res = await api.get(
        `/submissions/${submissionId}/answers/${questionId}/attachment`,
        { responseType: "blob" }
      );
      const href = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = href;
      link.setAttribute("download", attachment.filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(href);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="mt-3 flex flex-col gap-2">
      <div className="text-xs font-semibold text-[var(--color-text-muted)] uppercase tracking-wider flex items-center gap-1.5">
        <FileText size={13} />
        Uploaded Document
      </div>
      <div className="flex items-center justify-between gap-3 p-3.5 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)]">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-[var(--color-text)] truncate">
            {attachment.filename}
          </div>
          <div className="text-xs text-[var(--color-text-muted)] tabular-nums mt-0.5">
            {(attachment.size_bytes / 1024).toFixed(0)} KB
            {attachment.extracted_char_count > 0 &&
              ` · ${attachment.extracted_char_count.toLocaleString()} characters graded`}
          </div>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          loading={downloading}
          onClick={handleDownload}
          className="shrink-0"
        >
          <Download size={14} />
          {downloading ? "Downloading..." : "Download"}
        </Button>
      </div>
      {note && (
        <ErrorNotice
          tone="error"
          compact
          message={`${note}${
            attachment.extraction_error ? ` ${attachment.extraction_error}` : ""
          }`}
        />
      )}
    </div>
  );
};

const Results = () => {
  const { id: paramId } = useParams();
  const [searchParams] = useSearchParams();
  const paramSubmissionId = searchParams.get("submission");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isTeacher, isStudent } = useApp();

  const [selectedExamId, setSelectedExamId] = useState(null);
  const [selectedSubmissionId, setSelectedSubmissionId] = useState(null);
  const [expandedExamId, setExpandedExamId] = useState(null);
  const [overrideScore, setOverrideScore] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
  const [overrideError, setOverrideError] = useState("");
  const [overrideFieldErrors, setOverrideFieldErrors] = useState({});
  const [activeQuestionIndex, setActiveQuestionIndex] = useState(0);

  const overrideRefs = {
    score: useRef(null),
    reason: useRef(null),
  };

  const activeExamId = selectedExamId || expandedExamId || paramId;

  useEffect(() => {
    if (paramId) {
      setSelectedExamId(paramId);
    }
    if (paramSubmissionId) {
      setSelectedSubmissionId(paramSubmissionId);
    }
  }, [paramId, paramSubmissionId]);

  const { data: exams = [], isLoading: examsLoading, error: examsError } =
    useQuery({
      queryKey: ["teacher-exams"],
      queryFn: async () => {
        const res = await api.get("/exams");
        return res.data;
      },
      enabled: isTeacher,
    });

  void exams;
  void examsLoading;
  void examsError;

  const {
    data: overview = [],
    isLoading: overviewLoading,
    error: overviewError,
  } = useQuery({
    queryKey: ["teacher-overview"],
    queryFn: async () => {
      const res = await api.get("/analytics/overview");
      return res.data;
    },
    enabled: isTeacher,
  });

  const {
    data: examSubmissions = [],
    isLoading: examSubmissionsLoading,
    error: examSubmissionsError,
  } = useQuery({
    queryKey: ["exam-submissions", activeExamId],
    queryFn: async () => {
      const res = await api.get(`/submissions/exam/${activeExamId}`);
      return res.data;
    },
    enabled: isTeacher && !!activeExamId,
  });

  const {
    data: mySubmissions = [],
    isLoading: mySubmissionsLoading,
    error: mySubmissionsError,
  } = useQuery({
    queryKey: ["my-submissions", "my-results"],
    staleTime: 0,
    refetchOnMount: "always",
    refetchInterval: (query) =>
      query.state.data?.some((submission) => submission.status === "submitted")
        ? 4000
        : false,
    queryFn: async () => {
      const [examRes, assignmentRes, availableRes] = await Promise.all([
        api.get("/submissions/my"),
        api.get("/assignments/student/results").catch(() => ({ data: [] })),
        api.get("/assignments/student/available").catch(() => ({ data: [] })),
      ]);
      const normalizedAssignments = [...assignmentRes.data];
      for (const available of availableRes.data) {
        if (!available.total_score && available.total_score !== 0) continue;
        const existing = normalizedAssignments.find(
          (row) => row.assignment_id === available.id
        );
        const normalized = {
          id: existing?.id,
          assignment_id: available.id,
          status: "evaluated",
          submitted_at: existing?.submitted_at || null,
          total_score: available.total_score,
          assignment: {
            title: available.title,
            total_marks: available.total_marks,
          },
        };
        if (existing) {
          Object.assign(existing, normalized);
        } else {
          normalizedAssignments.push(normalized);
        }
      }
      return [...examRes.data, ...normalizedAssignments];
    },
    enabled: isStudent,
  });

  const {
    data: questions = [],
    isLoading: questionsLoading,
    error: questionsError,
  } = useQuery({
    queryKey: ["exam-questions", activeExamId],
    queryFn: async () => {
      const res = await api.get(`/exams/${activeExamId}/questions`);
      return res.data;
    },
    enabled: !!activeExamId,
  });

  const { data: activeSubmissionObj, isLoading: submissionObjLoading } =
    useQuery({
      queryKey: ["submission-detail", selectedSubmissionId],
      queryFn: async () => {
        const res = await api.get(`/submissions/${selectedSubmissionId}`);
        return res.data;
      },
      enabled: !!selectedSubmissionId,
    });

  const {
    data: evaluation,
    isLoading: evaluationLoading,
    error: evaluationError,
  } = useQuery({
    queryKey: ["evaluation", selectedSubmissionId],
    queryFn: async () => {
      const res = await api.get(
        `/submissions/${selectedSubmissionId}/evaluation`
      );
      return res.data;
    },
    enabled: !!selectedSubmissionId,
  });

  const { data: exam } = useQuery({
    queryKey: ["exam-detail", activeExamId],
    queryFn: async () => {
      const res = await api.get(`/exams/${activeExamId}`);
      return res.data;
    },
    enabled: !!activeExamId,
  });

  const regradeMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post(
        `/submissions/${selectedSubmissionId}/regrade`
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["submission-detail", selectedSubmissionId],
      });
      queryClient.invalidateQueries({
        queryKey: ["evaluation", selectedSubmissionId],
      });
      queryClient.invalidateQueries({
        queryKey: ["exam-submissions", activeExamId],
      });
      queryClient.invalidateQueries({ queryKey: ["teacher-overview"] });
    },
  });

  const overrideMutation = useMutation({
    mutationFn: async ({ score, reason }) => {
      const res = await api.post(
        `/submissions/${selectedSubmissionId}/override`,
        {
          total_score: parseFloat(score),
          override_reason: reason,
        }
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["evaluation", selectedSubmissionId],
      });
      queryClient.invalidateQueries({
        queryKey: ["exam-submissions", activeExamId],
      });
      queryClient.invalidateQueries({
        queryKey: ["submission-detail", selectedSubmissionId],
      });
      queryClient.invalidateQueries({ queryKey: ["teacher-all-submissions"] });
      setOverrideScore("");
      setOverrideReason("");
      setOverrideError("");
    },
    onError: (err) => {
      setOverrideError(
        friendlyError(err, "Score could not be updated. Please try again.")
      );
    },
  });

  const handleOverrideSubmit = (e) => {
    e.preventDefault();
    setOverrideError("");
    const nextErrors = {};
    if (
      overrideScore === "" ||
      isNaN(overrideScore) ||
      Number(overrideScore) < 0
    ) {
      nextErrors.score = "Enter a valid score.";
    } else if (
      exam?.total_marks != null &&
      Number(overrideScore) > Number(exam.total_marks)
    ) {
      nextErrors.score = `Score cannot exceed ${exam.total_marks} marks.`;
    }
    if (!overrideReason.trim()) {
      nextErrors.reason = "Enter a reason for the override.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setOverrideFieldErrors(nextErrors);
      focusFirstInvalid(nextErrors, overrideRefs);
      return;
    }
    setOverrideFieldErrors({});
    overrideMutation.mutate({
      score: overrideScore,
      reason: overrideReason.trim(),
    });
  };

  const openPerformanceDetails = (assessment) => {
    if (assessment.assessment_type === "assignment") {
      navigate(`/assignments/${assessment.id}`);
      return;
    }
    setSelectedSubmissionId(null);
    setSelectedExamId(assessment.id);
    setExpandedExamId(null);
    navigate(`/results/${assessment.id}`);
  };

  const getQuestionScore = (q) => {
    if (!evaluation) return 0;
    const mcqEval = evaluation.mcq_results?.find((m) => m.question_id === q.id);
    const subjEvals =
      evaluation.criterion_scores?.filter((c) =>
        q.rubrics?.some((r) => r.id === c.criterion_id)
      ) || [];

    if (mcqEval) {
      return mcqEval.is_correct ? q.marks : 0;
    } else if (subjEvals.length > 0) {
      return subjEvals.reduce((sum, c) => sum + c.score, 0);
    }
    return 0;
  };

  if (selectedSubmissionId) {
    const activeQuestion = questions[activeQuestionIndex];
    const activeQuestionScore = activeQuestion
      ? getQuestionScore(activeQuestion)
      : 0;
    const activeStudAns = activeQuestion
      ? activeSubmissionObj?.answers?.find(
          (a) => a.question_id === activeQuestion.id
        )
      : null;
    const activeMcqEval = activeQuestion
      ? evaluation?.mcq_results?.find((m) => m.question_id === activeQuestion.id)
      : null;
    const activeSubjEvals = activeQuestion
      ? evaluation?.criterion_scores?.filter((c) =>
          activeQuestion.rubrics?.some((r) => r.id === c.criterion_id)
        ) || []
      : [];

    const isPending = activeSubmissionObj?.status !== "evaluated";
    const gradingFailed = activeSubmissionObj?.status === "grading_failed";
    const needsReview = Boolean(evaluation?.needs_review);

    return (
      <div className="flex flex-col gap-5 animate-fade-in">
        <Card padding="sm" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSelectedSubmissionId(null);
                setOverrideError("");
              }}
              className="shrink-0"
            >
              <ChevronLeft size={16} />
              Back
            </Button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1
                  className="text-lg font-bold text-[var(--color-text)] m-0 truncate"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {exam?.title || "Exam Results"}
                </h1>
                {exam?.subject && <Badge tone="primary">{exam.subject}</Badge>}
              </div>
              {activeSubmissionObj?.student && (
                <p className="text-xs text-[var(--color-text-muted)] mt-0.5 mb-0">
                  Student:{" "}
                  <strong className="text-[var(--color-text-secondary)]">
                    {activeSubmissionObj.student?.user?.full_name}
                  </strong>{" "}
                  <span style={{ fontFamily: "var(--font-mono)" }}>
                    ({activeSubmissionObj.student?.roll_number})
                  </span>
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {activeSubmissionObj?.status === "evaluated" &&
              activeSubmissionObj.total_score !== null && (
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-[var(--radius-full)] bg-[var(--color-success-soft)] border border-[var(--color-success-border)]">
                  <Award size={16} className="text-[var(--color-success)]" />
                  <span className="text-xs font-medium text-[var(--color-success)]">
                    Score
                  </span>
                  <span className="text-base font-bold text-[var(--color-success)] tabular-nums">
                    {activeSubmissionObj.total_score}
                  </span>
                  <span className="text-xs text-[var(--color-text-muted)] tabular-nums">
                    / {exam?.total_marks}
                  </span>
                </div>
              )}
            {isPending && !gradingFailed && (
              <Badge tone="info">Awaiting Evaluation</Badge>
            )}
            {gradingFailed && <SubmissionStatusBadge status="grading_failed" />}
            {needsReview && (
              <SubmissionStatusBadge status="evaluated" needsReview />
            )}
          </div>
        </Card>

        {gradingFailed && (
          <div className="p-4 rounded-[var(--radius-md)] bg-[var(--color-danger-soft)] border border-[var(--color-danger-border)] text-[var(--color-danger)] text-sm flex items-start gap-3">
            <AlertTriangle size={18} className="shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <strong className="font-semibold">
                Automatic grading could not complete.
              </strong>{" "}
              The AI provider was unreachable or rejected the request. Nothing
              has been scored.
              {isTeacher && " Retry grading, or set the score manually below."}
              {isTeacher && (
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <Button
                    variant="danger"
                    size="sm"
                    loading={regradeMutation.isPending}
                    onClick={() => regradeMutation.mutate()}
                  >
                    <RefreshCw
                      size={14}
                      className={regradeMutation.isPending ? "spin" : undefined}
                    />
                    {regradeMutation.isPending ? "Retrying..." : "Retry grading"}
                  </Button>
                  {regradeMutation.isError && (
                    <span className="text-xs">
                      {friendlyError(
                        regradeMutation.error,
                        "Grading could not be restarted."
                      )}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {needsReview && (
          <ErrorNotice
            tone="warning"
            message={`This result needs your review. ${
              evaluation?.review_reason ||
              "Part of this submission could not be assessed automatically."
            }`}
          />
        )}

        {submissionObjLoading || evaluationLoading || questionsLoading ? (
          <LoadingState label="Loading evaluation breakdown..." />
        ) : isPending ? (
          <Card className="py-12 px-6 flex flex-col items-center text-center gap-4">
            <div className="w-14 h-14 rounded-[var(--radius-lg)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)] flex items-center justify-center text-[var(--color-text-muted)]">
              <Clock size={28} strokeWidth={1.75} />
            </div>
            <div>
              <h2
                className="text-xl font-bold text-[var(--color-text)] m-0"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Awaiting Evaluation
              </h2>
              <p className="text-sm text-[var(--color-text-muted)] mt-1.5 mb-0 max-w-md leading-relaxed">
                This submission has no final score yet. Results will appear here
                once it is evaluated.
              </p>
            </div>

            {isTeacher && activeSubmissionObj?.status !== "in_progress" && (
              <Card
                padding="md"
                className="w-full max-w-md text-left bg-[var(--color-surface-subtle)] mt-2"
              >
                <h3
                  className="text-sm font-bold text-[var(--color-text)] m-0"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Manual Evaluation
                </h3>
                <p className="text-xs text-[var(--color-text-muted)] mt-1 mb-4 leading-relaxed">
                  Review the student's work, enter a final score, and record why
                  you assigned it.
                  {exam?.total_marks != null
                    ? ` Maximum: ${exam.total_marks} marks.`
                    : ""}
                </p>
                {overrideError && (
                  <div className="mb-3">
                    <ErrorNotice message={overrideError} compact />
                  </div>
                )}
                {overrideMutation.isSuccess && (
                  <div className="mb-3">
                    <ErrorNotice
                      tone="success"
                      message="Manual grade saved."
                      compact
                    />
                  </div>
                )}
                <form
                  onSubmit={handleOverrideSubmit}
                  noValidate
                  className="flex flex-col gap-3"
                >
                  <FormField
                    label="Final Score"
                    htmlFor="manual-grade-score"
                    error={overrideFieldErrors.score}
                  >
                    <Input
                      id="manual-grade-score"
                      ref={overrideRefs.score}
                      type="number"
                      min="0"
                      max={exam?.total_marks}
                      step="0.1"
                      placeholder={`Score out of ${
                        exam?.total_marks ?? "total marks"
                      }`}
                      value={overrideScore}
                      onChange={(event) => {
                        setOverrideScore(event.target.value);
                        if (overrideFieldErrors.score) {
                          setOverrideFieldErrors((errors) => ({
                            ...errors,
                            score: undefined,
                          }));
                        }
                      }}
                      error={Boolean(overrideFieldErrors.score)}
                      aria-invalid={Boolean(overrideFieldErrors.score)}
                    />
                  </FormField>
                  <FormField
                    label="Teacher's Feedback / Reason"
                    htmlFor="manual-grade-reason"
                    error={overrideFieldErrors.reason}
                  >
                    <Textarea
                      id="manual-grade-reason"
                      ref={overrideRefs.reason}
                      rows={3}
                      value={overrideReason}
                      onChange={(event) => {
                        setOverrideReason(event.target.value);
                        if (overrideFieldErrors.reason) {
                          setOverrideFieldErrors((errors) => ({
                            ...errors,
                            reason: undefined,
                          }));
                        }
                      }}
                      error={Boolean(overrideFieldErrors.reason)}
                      aria-invalid={Boolean(overrideFieldErrors.reason)}
                      placeholder="Explain the score awarded"
                    />
                  </FormField>
                  <Button
                    type="submit"
                    fullWidth
                    loading={overrideMutation.isPending}
                    disabled={activeSubmissionObj?.status === "in_progress"}
                  >
                    {overrideMutation.isPending
                      ? "Saving grade..."
                      : "Save Manual Grade"}
                  </Button>
                </form>
              </Card>
            )}

            <Button
              variant="secondary"
              onClick={() => setSelectedSubmissionId(null)}
              className="mt-2"
            >
              Return to Submissions
            </Button>
          </Card>
        ) : evaluationError || questionsError ? (
          <ErrorNotice message="The feedback for this submission could not be loaded." />
        ) : (
          <div
            className="plixor-grid-3pane"
            style={{ height: "calc(100vh - 205px)" }}
          >
            <Card padding="none" className="flex flex-col overflow-hidden">
              <div className="px-4 py-3.5 bg-[var(--color-surface-subtle)] border-b border-[var(--color-border)] flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
                  Questions Outline
                </span>
                <span className="text-xs text-[var(--color-text-muted)] tabular-nums">
                  {questions.length} total
                </span>
              </div>
              <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1">
                {questions.map((q, idx) => {
                  const qScore = getQuestionScore(q);
                  const isActive = activeQuestionIndex === idx;
                  const isFullMarks = qScore === q.marks;
                  const isZeroMarks = qScore === 0;
                  const tone = isFullMarks
                    ? "success"
                    : isZeroMarks
                    ? "danger"
                    : "warning";

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setActiveQuestionIndex(idx)}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-[var(--radius-sm)] text-left transition-all cursor-pointer border ${
                        isActive
                          ? "bg-[var(--color-primary-soft)] border-[var(--color-primary-border)]"
                          : "bg-transparent border-transparent hover:bg-[var(--color-surface-subtle)]"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-sm font-bold ${
                              isActive
                                ? "text-[var(--color-primary)]"
                                : "text-[var(--color-text)]"
                            }`}
                          >
                            Q{idx + 1}
                          </span>
                          <Badge tone="neutral">
                            {q.question_type === "mcq" ? "MCQ" : "Subj"}
                          </Badge>
                        </div>
                        <div className="text-xs text-[var(--color-text-muted)] truncate mt-0.5">
                          {q.question_text}
                        </div>
                      </div>
                      <Badge tone={tone} className="tabular-nums shrink-0">
                        {qScore.toFixed(1)}/{q.marks}
                      </Badge>
                    </button>
                  );
                })}
              </div>
            </Card>

            <Card padding="none" className="flex flex-col overflow-hidden">
              {activeQuestion ? (
                <>
                  <div className="px-5 py-3.5 bg-[var(--color-surface-subtle)] border-b border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[var(--color-text)]">
                      Question {activeQuestionIndex + 1} Answer Sheet
                    </span>
                    <span className="text-xs font-medium text-[var(--color-text-muted)] tabular-nums">
                      Weight: {activeQuestion.marks} pts ·{" "}
                      {activeQuestion.difficulty}
                    </span>
                  </div>

                  <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-6">
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-2 flex items-center gap-1.5">
                        <FileText size={13} />
                        Question Prompt
                      </div>
                      <div className="text-sm leading-relaxed text-[var(--color-text)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)] rounded-[var(--radius-md)] p-4 whitespace-pre-line">
                        {activeQuestion.question_text}
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-2 flex items-center gap-1.5">
                        <BookOpen size={13} />
                        Student Response
                      </div>

                      {activeQuestion.question_type === "mcq" ? (
                        <div className="flex flex-col gap-2.5">
                          {activeQuestion.options.map((opt) => {
                            const isSelected =
                              activeStudAns?.selected_option_id === opt.id;
                            const isModelCorrect = opt.is_correct;

                            let boxStyle =
                              "bg-[var(--color-card)] border-[var(--color-border)]";
                            let indicator = null;

                            if (isSelected) {
                              boxStyle =
                                "bg-[var(--color-primary-soft)] border-[var(--color-primary)]";
                            }
                            if (isModelCorrect) {
                              boxStyle =
                                "bg-[var(--color-success-soft)] border-[var(--color-success-border)]";
                              indicator = (
                                <Badge tone="success">
                                  <Check size={12} />
                                  Correct Answer
                                </Badge>
                              );
                            }
                            if (isSelected && !isModelCorrect) {
                              boxStyle =
                                "bg-[var(--color-danger-soft)] border-[var(--color-danger-border)]";
                              indicator = (
                                <Badge tone="danger">
                                  <X size={12} />
                                  Your Answer (Incorrect)
                                </Badge>
                              );
                            } else if (isSelected && isModelCorrect) {
                              indicator = (
                                <Badge tone="success">
                                  <Check size={12} />
                                  Your Answer (Correct)
                                </Badge>
                              );
                            }

                            return (
                              <div
                                key={opt.id}
                                className={`px-4 py-3 rounded-[var(--radius-md)] border flex flex-wrap items-center justify-between gap-2 ${boxStyle}`}
                              >
                                <span
                                  className={`text-sm text-[var(--color-text)] ${
                                    isSelected ? "font-semibold" : "font-normal"
                                  }`}
                                >
                                  {opt.option_text}
                                </span>
                                {indicator}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="text-sm leading-relaxed text-[var(--color-text)] bg-[var(--color-card)] border border-[var(--color-border)] rounded-[var(--radius-md)] p-4 min-h-[120px] whitespace-pre-line break-words">
                          {activeStudAns?.answer_text ? (
                            activeStudAns.answer_text
                          ) : activeStudAns?.attachment ? (
                            <span className="text-[var(--color-text-muted)] italic">
                              Answered by uploaded document — see below.
                            </span>
                          ) : (
                            <span className="text-[var(--color-text-muted)] italic">
                              No answer submitted for this question.
                            </span>
                          )}
                        </div>
                      )}

                      {activeStudAns?.attachment && (
                        <AttachedDocument
                          attachment={activeStudAns.attachment}
                          submissionId={selectedSubmissionId}
                          questionId={activeQuestion.id}
                        />
                      )}
                    </div>

                    {activeQuestion.model_answer && (
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-2 flex items-center gap-1.5">
                          <Check
                            size={13}
                            className="text-[var(--color-success)]"
                          />
                          Reference / Model Answer
                        </div>
                        <div className="text-sm leading-relaxed text-[var(--color-success)] bg-[var(--color-success-soft)] border border-[var(--color-success-border)] rounded-[var(--radius-md)] p-4 whitespace-pre-line break-words">
                          {activeQuestion.model_answer}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center p-8 text-sm text-[var(--color-text-muted)]">
                  Select a question to view answer sheet.
                </div>
              )}
            </Card>

            <Card padding="none" className="flex flex-col overflow-hidden">
              <div className="px-5 py-3.5 bg-[var(--color-surface-subtle)] border-b border-[var(--color-border)]">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
                  Rubric & Feedback
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-5">
                <div className="p-4 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)] text-center">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                    Question Score
                  </div>
                  <div
                    className="text-3xl font-bold text-[var(--color-primary)] tabular-nums"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {activeQuestionScore.toFixed(1)}{" "}
                    <span className="text-sm font-medium text-[var(--color-text-muted)]">
                      / {activeQuestion?.marks} pts
                    </span>
                  </div>
                </div>

                {activeQuestion?.question_type === "subjective" && (
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-2.5 mt-0">
                      Rubric Criteria Checklist
                    </h4>
                    <div className="flex flex-col gap-2.5">
                      {activeQuestion.rubrics &&
                      activeQuestion.rubrics.length > 0
                        ? activeQuestion.rubrics.map((rub) => {
                            const evalScore = activeSubjEvals.find(
                              (c) => c.criterion_id === rub.id
                            );
                            const isApplied = evalScore !== undefined;
                            const scoreValue = evalScore ? evalScore.score : 0;

                            return (
                              <div
                                key={rub.id}
                                className={`p-3 rounded-[var(--radius-md)] border transition-colors ${
                                  isApplied
                                    ? "bg-[var(--color-success-soft)] border-[var(--color-success-border)]"
                                    : "bg-[var(--color-card)] border-[var(--color-border)]"
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-start gap-2.5 min-w-0">
                                    <div
                                      className={`w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 mt-0.5 ${
                                        isApplied
                                          ? "bg-[var(--color-success)] border-[var(--color-success)] text-[var(--color-primary-text)]"
                                          : "border-[var(--color-border-strong)]"
                                      }`}
                                    >
                                      {isApplied && (
                                        <Check size={11} strokeWidth={3} />
                                      )}
                                    </div>
                                    <div className="min-w-0">
                                      <div
                                        className={`text-xs font-semibold ${
                                          isApplied
                                            ? "text-[var(--color-success)]"
                                            : "text-[var(--color-text)]"
                                        }`}
                                      >
                                        {rub.criterion_name}
                                      </div>
                                      <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5 leading-snug">
                                        {rub.description}
                                      </div>
                                    </div>
                                  </div>
                                  <span
                                    className={`text-xs font-bold tabular-nums whitespace-nowrap shrink-0 ${
                                      isApplied
                                        ? "text-[var(--color-success)]"
                                        : "text-[var(--color-text-muted)]"
                                    }`}
                                  >
                                    {scoreValue.toFixed(1)} / {rub.marks}
                                  </span>
                                </div>

                                {isApplied && evalScore.feedback && (
                                  <div className="mt-2.5 p-2.5 rounded-[var(--radius-sm)] bg-[var(--color-card)] border border-[var(--color-border)] text-xs text-[var(--color-text-secondary)] flex items-start gap-2 leading-relaxed">
                                    <MessageSquare
                                      size={12}
                                      className="text-[var(--color-success)] shrink-0 mt-0.5"
                                    />
                                    <span>{evalScore.feedback}</span>
                                  </div>
                                )}
                              </div>
                            );
                          })
                        : activeSubjEvals.map((ce) => (
                            <div
                              key={ce.id}
                              className="p-3 rounded-[var(--radius-md)] bg-[var(--color-success-soft)] border border-[var(--color-success-border)]"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-[var(--color-success)]">
                                  Evaluation Point
                                </span>
                                <span className="text-xs font-bold text-[var(--color-success)] tabular-nums">
                                  {ce.score} pts
                                </span>
                              </div>
                              <div className="mt-1.5 text-xs text-[var(--color-text-secondary)] leading-relaxed">
                                {ce.feedback}
                              </div>
                            </div>
                          ))}
                    </div>
                  </div>
                )}

                {activeQuestion?.question_type === "mcq" && activeMcqEval && (
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-2 mt-0">
                      AI Explanation
                    </h4>
                    <div className="p-3 rounded-[var(--radius-md)] bg-[var(--color-info-soft)] border border-[var(--color-info-border)] text-xs text-[var(--color-info)] leading-relaxed flex items-start gap-2">
                      <Info size={14} className="shrink-0 mt-0.5" />
                      <span>{activeMcqEval.explanation}</span>
                    </div>
                  </div>
                )}

                {isTeacher && (
                  <div className="mt-auto pt-4 border-t border-[var(--color-border)]">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-3 mt-0">
                      Grade Adjustment
                    </h4>

                    {overrideError && (
                      <div className="mb-3 p-2.5 rounded-[var(--radius-sm)] bg-[var(--color-danger-soft)] border border-[var(--color-danger-border)] text-xs text-[var(--color-danger)] flex items-center gap-1.5">
                        <AlertCircle size={14} className="shrink-0" />
                        <span>{overrideError}</span>
                      </div>
                    )}
                    {overrideMutation.isSuccess && (
                      <div className="mb-3 p-2.5 rounded-[var(--radius-sm)] bg-[var(--color-success-soft)] border border-[var(--color-success-border)] text-xs text-[var(--color-success)] flex items-center gap-1.5">
                        <Check size={14} className="shrink-0" />
                        <span>Adjusted grade saved!</span>
                      </div>
                    )}

                    <form
                      onSubmit={handleOverrideSubmit}
                      noValidate
                      className="flex flex-col gap-3"
                    >
                      <FormField
                        label="Adjusted Final Score"
                        error={overrideFieldErrors.score}
                      >
                        <Input
                          ref={overrideRefs.score}
                          type="number"
                          step="0.1"
                          placeholder="e.g. 42.5"
                          value={overrideScore}
                          onChange={(e) => {
                            setOverrideScore(e.target.value);
                            if (overrideFieldErrors.score) {
                              setOverrideFieldErrors((p) => ({
                                ...p,
                                score: undefined,
                              }));
                            }
                          }}
                          error={Boolean(overrideFieldErrors.score)}
                          aria-invalid={Boolean(overrideFieldErrors.score)}
                        />
                      </FormField>
                      <FormField
                        label="Justification / Reason"
                        error={overrideFieldErrors.reason}
                      >
                        <Textarea
                          ref={overrideRefs.reason}
                          rows={3}
                          placeholder="Reason for overriding the AI grading..."
                          value={overrideReason}
                          onChange={(e) => {
                            setOverrideReason(e.target.value);
                            if (overrideFieldErrors.reason) {
                              setOverrideFieldErrors((p) => ({
                                ...p,
                                reason: undefined,
                              }));
                            }
                          }}
                          error={Boolean(overrideFieldErrors.reason)}
                          aria-invalid={Boolean(overrideFieldErrors.reason)}
                        />
                      </FormField>
                      <Button
                        type="submit"
                        fullWidth
                        loading={overrideMutation.isPending}
                      >
                        {overrideMutation.isPending
                          ? "Saving..."
                          : "Override Grade"}
                      </Button>
                    </form>
                  </div>
                )}

                {isStudent && evaluation?.is_overridden && (
                  <div className="mt-auto p-3.5 rounded-[var(--radius-md)] bg-[var(--color-warning-soft)] border border-[var(--color-warning-border)] text-xs text-[var(--color-warning)]">
                    <div className="font-bold mb-1 flex items-center gap-1.5">
                      <AlertTriangle size={14} />
                      Teacher Adjustment Applied
                    </div>
                    <span>Reason: {evaluation.override_reason}</span>
                  </div>
                )}
              </div>
            </Card>
          </div>
        )}
      </div>
    );
  }

  if (isStudent) {
    return (
      <div className="flex flex-col gap-6 animate-fade-in">
        <div>
          <h1
            className="text-2xl sm:text-3xl font-bold text-[var(--color-text)] m-0 tracking-tight"
            style={{ fontFamily: "var(--font-display)" }}
          >
            My Results
          </h1>
          <p className="text-sm text-[var(--color-text-muted)] mt-1 mb-0">
            View your past exam and assignment submissions with detailed grading
            reports.
          </p>
        </div>

        {mySubmissionsLoading ? (
          <LoadingState label="Loading your results..." />
        ) : mySubmissionsError ? (
          <ErrorNotice message="Your results could not be loaded right now." />
        ) : mySubmissions.length > 0 ? (
          <Table>
            <TableHead>
              <tr>
                <TableHeader>Assessment</TableHeader>
                <TableHeader>Subject</TableHeader>
                <TableHeader>Date Submitted</TableHeader>
                <TableHeader>Status</TableHeader>
                <TableHeader>Score</TableHeader>
                <TableHeader align="right" />
              </tr>
            </TableHead>
            <TableBody>
              {mySubmissions.map((sub, index) => (
                <TableRow
                  key={sub.id ?? `assignment-${sub.assignment_id}-${index}`}
                >
                  <TableCell className="font-semibold">
                    {sub.assignment?.title || sub.exam?.title}
                  </TableCell>
                  <TableCell className="text-[var(--color-text-secondary)]">
                    {sub.assignment ? "Assignment" : sub.exam?.subject}
                  </TableCell>
                  <TableCell
                    numeric
                    className="text-[var(--color-text-secondary)]"
                  >
                    {new Date(
                      sub.submitted_at || sub.started_at
                    ).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    <SubmissionStatusBadge status={sub.status} />
                  </TableCell>
                  <TableCell numeric className="font-bold">
                    {sub.status === "evaluated" && sub.total_score !== null
                      ? `${sub.total_score} / ${
                          sub.assignment?.total_marks ?? sub.exam?.total_marks
                        }`
                      : sub.status === "submitted"
                      ? "Marking..."
                      : "—"}
                  </TableCell>
                  <TableCell align="right">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        if (sub.assignment_id) {
                          navigate(`/assignments/${sub.assignment_id}`);
                          return;
                        }
                        setSelectedSubmissionId(sub.id);
                        setSelectedExamId(sub.exam_id);
                      }}
                    >
                      View Feedback
                      <ArrowRight size={14} />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <EmptyState
            icon={Award}
            title="No submissions recorded yet"
            description="Complete an exam or assignment to view your grades and AI feedback here."
          />
        )}
      </div>
    );
  }

  if (isTeacher && activeExamId) {
    return (
      <div className="flex flex-col gap-5 animate-fade-in">
        <Card
          padding="sm"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSelectedExamId(null);
                navigate("/results");
              }}
              className="shrink-0"
            >
              <ChevronLeft size={16} />
              Back to Exams
            </Button>
            <div className="min-w-0">
              <h1
                className="text-lg font-bold text-[var(--color-text)] m-0 truncate"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {exam?.title || "Exam Submissions"}
              </h1>
              <p className="text-xs text-[var(--color-text-muted)] mt-0.5 mb-0">
                Class submissions list for{" "}
                <strong className="text-[var(--color-text-secondary)]">
                  {exam?.subject}
                </strong>
              </p>
            </div>
          </div>
          <Badge tone="neutral" className="tabular-nums self-start sm:self-auto">
            Total Weight: {exam?.total_marks} pts
          </Badge>
        </Card>

        {examSubmissionsLoading ? (
          <LoadingState label="Loading submissions..." />
        ) : examSubmissionsError ? (
          <ErrorNotice message="Submissions for this exam could not be loaded." />
        ) : examSubmissions.length > 0 ? (
          <Table>
            <TableHead>
              <tr>
                <TableHeader>Student Name</TableHeader>
                <TableHeader>Roll Number</TableHeader>
                <TableHeader>Warnings</TableHeader>
                <TableHeader>Status</TableHeader>
                <TableHeader>Score</TableHeader>
                <TableHeader align="right" />
              </tr>
            </TableHead>
            <TableBody>
              {examSubmissions.map((sub) => (
                <TableRow
                  key={sub.id}
                  onClick={() => setSelectedSubmissionId(sub.id)}
                >
                  <TableCell className="font-semibold">
                    {sub.student?.user?.full_name}
                  </TableCell>
                  <TableCell
                    className="text-[var(--color-text-secondary)]"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {sub.student?.roll_number}
                  </TableCell>
                  <TableCell numeric>
                    <span
                      className={`font-semibold ${
                        sub.warning_count > 0
                          ? "text-[var(--color-danger)]"
                          : "text-[var(--color-text-muted)]"
                      }`}
                    >
                      {sub.warning_count}
                    </span>
                  </TableCell>
                  <TableCell>
                    <SubmissionStatusBadge status={sub.status} />
                  </TableCell>
                  <TableCell numeric className="font-bold">
                    {sub.total_score !== null
                      ? `${sub.total_score} / ${exam?.total_marks}`
                      : "—"}
                  </TableCell>
                  <TableCell align="right">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-[var(--color-primary)]"
                    >
                      View Evaluation
                      <ArrowRight size={14} />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <EmptyState
            icon={FileText}
            title="No submissions yet"
            description="Student submissions will appear here once they finish this exam."
          />
        )}
      </div>
    );
  }

  if (isTeacher) {
    const examStats = overview.map((row) => ({
      id: row.exam_id,
      assessment_type: row.assessment_type,
      title: row.title,
      subject: row.subject,
      status: row.status,
      total_marks: row.total_marks,
      count: row.total_submissions,
      avg: row.evaluated_submissions ? row.average_score.toFixed(1) : "—",
      high: row.evaluated_submissions ? row.highest_score.toFixed(1) : "—",
      low: row.evaluated_submissions ? row.lowest_score.toFixed(1) : "—",
      passRate: row.evaluated_submissions
        ? `${row.pass_rate.toFixed(0)}%`
        : "—",
    }));

    return (
      <div className="flex flex-col gap-6 animate-fade-in">
        <div>
          <h1
            className="text-2xl sm:text-3xl font-bold text-[var(--color-text)] m-0 tracking-tight"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Class Performance
          </h1>
          <p className="text-sm text-[var(--color-text-muted)] mt-1 mb-0">
            Monitor grades, class averages, and pass rate analytics across all
            sections and assessments.
          </p>
        </div>

        {overviewLoading ? (
          <LoadingState label="Loading performance analytics..." />
        ) : overviewError ? (
          <ErrorNotice message="Class performance could not be loaded right now." />
        ) : examStats.length > 0 ? (
          <Table>
            <TableHead>
              <tr>
                <TableHeader>Assessment</TableHeader>
                <TableHeader>Subject</TableHeader>
                <TableHeader>Submissions</TableHeader>
                <TableHeader>Average</TableHeader>
                <TableHeader>Highest</TableHeader>
                <TableHeader>Lowest</TableHeader>
                <TableHeader>Pass Rate</TableHeader>
                <TableHeader align="right" />
              </tr>
            </TableHead>
            <TableBody>
              {examStats.map((ex) => {
                const passTone =
                  ex.passRate === "—"
                    ? "neutral"
                    : parseFloat(ex.passRate) >= 70
                    ? "success"
                    : "warning";

                return (
                  <TableRow key={ex.id}>
                    <TableCell className="font-semibold">{ex.title}</TableCell>
                    <TableCell className="text-[var(--color-text-secondary)]">
                      {ex.subject}
                    </TableCell>
                    <TableCell numeric>{ex.count} submissions</TableCell>
                    <TableCell
                      numeric
                      className="font-semibold text-[var(--color-primary)]"
                    >
                      {ex.avg !== "—" ? `${ex.avg} / ${ex.total_marks}` : "—"}
                    </TableCell>
                    <TableCell
                      numeric
                      className="font-semibold text-[var(--color-success)]"
                    >
                      {ex.high !== "—" ? `${ex.high} / ${ex.total_marks}` : "—"}
                    </TableCell>
                    <TableCell
                      numeric
                      className="font-semibold text-[var(--color-danger)]"
                    >
                      {ex.low !== "—" ? `${ex.low} / ${ex.total_marks}` : "—"}
                    </TableCell>
                    <TableCell numeric>
                      <Badge tone={passTone}>{ex.passRate}</Badge>
                    </TableCell>
                    <TableCell align="right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openPerformanceDetails(ex)}
                      >
                        Details
                        <ArrowRight size={14} />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        ) : (
          <EmptyState
            icon={BarChart3}
            title="No assessments created yet"
            description="Class performance metrics will appear here once you create exams or assignments."
          />
        )}
      </div>
    );
  }

  return (
    <EmptyState
      icon={ShieldAlert}
      title="Access denied"
      description="You must be signed in as a student or teacher to view results."
    />
  );
};

export default Results;
