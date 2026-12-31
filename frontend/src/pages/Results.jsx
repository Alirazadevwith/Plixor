import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate, useSearchParams, useLocation } from "react-router-dom";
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
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Info,
  Lightbulb,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
  ArrowUpDown,
} from "lucide-react";
import { useApp } from "../hooks/useApp";
import api from "../api/api";
import SubmissionStatusBadge from "../components/SubmissionStatusBadge";
import { isAwaitingMarks, isProvisional } from "../lib/results";
import ErrorNotice from "../components/ErrorNotice";
import { focusFirstInvalid } from "../components/FieldError";
import friendlyError, { isMissingStudentRecord } from "../lib/errors";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FilterTabs,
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

const splitCriterionFeedback = (feedback = "") => {
  const text = String(feedback || "").trim();
  if (!text) return { strength: "", mistake: "", improvement: "", remaining: "" };

  const labeledSection = (labelPattern, nextLabelPatterns) => {
    const labelMatch = text.match(labelPattern);
    if (!labelMatch) return "";

    const start = text.indexOf(labelMatch[0]) + labelMatch[0].length;
    const rest = text.slice(start);
    let end = rest.length;

    for (const pattern of nextLabelPatterns) {
      const match = rest.match(pattern);
      if (match) end = Math.min(end, rest.indexOf(match[0]));
    }

    return rest.slice(0, end).replace(/^\s*[:\-]\s*/, "").trim();
  };

  const nextDiagnosticLabels = [
    /(?:How to improve|Improvement|Correction)\s*:/i,
    /(?:What went well|Strength|Strong point)\s*:/i,
  ];
  const nextImprovementLabels = [
    /(?:Why marks were deducted|Mistake|Deduction)\s*:/i,
    /(?:What went well|Strength|Strong point)\s*:/i,
  ];

  const mistake = labeledSection(
    /(?:Why marks were deducted|Mistake|Deduction)\s*:/i,
    nextDiagnosticLabels
  );
  const improvement = labeledSection(
    /(?:How to improve|Improvement|Correction)\s*:/i,
    nextImprovementLabels
  );
  const strength = labeledSection(
    /(?:What went well|Strength|Strong point)\s*:/i,
    [
      /(?:Why marks were deducted|Mistake|Deduction)\s*:/i,
      /(?:How to improve|Improvement|Correction)\s*:/i,
    ]
  );

  if (!mistake && !improvement && text) {
    const improveMatch = text.match(/(?:How to improve|How can improve|Improvement|Correction)\s*:?/i);
    if (improveMatch) {
      const improveStart = text.indexOf(improveMatch[0]);
      const prefix = text.slice(0, improveStart).trim();
      const improvementText = text.slice(improveStart + improveMatch[0].length).replace(/^\s*[:\-]\s*/, "").trim();
      if (prefix) {
        return {
          strength,
          mistake: prefix,
          improvement: improvementText,
          remaining: "",
        };
      }
    }

    const blankAnswer = /(?:blank|empty|no response|no answer|did not submit|nothing submitted)/i.test(text);
    const correctionHint = /(?:describe|include|add|provide|outline|contrast|specify|explain)/i.test(text);
    if (blankAnswer && correctionHint) {
      const sentences = text.split(/(?<=[.!?])\s+/);
      if (sentences.length > 1) {
        return {
          strength,
          mistake: sentences.slice(0, -1).join(" "),
          improvement: sentences.at(-1),
          remaining: "",
        };
      }
    }
  }

  return {
    strength,
    mistake,
    improvement,
    remaining: strength || mistake || improvement ? "" : text,
  };
};

const getBriefCriterionFeedback = (sections, fallback = "") => {
  const text = (
    sections.mistake ||
    sections.improvement ||
    sections.strength ||
    sections.remaining ||
    fallback
  ).replace(/\s+/g, " ").trim();
  if (text.length <= 160) return text;
  const boundary = text.lastIndexOf(" ", 157);
  return `${text.slice(0, boundary > 100 ? boundary : 157).trimEnd()}…`;
};

const getCitedLineNumbers = (text = "") => {
  const citedLines = new Set();
  const lineCitationPattern = /\bLines?\s+(\d+)(?:\s*[-–]\s*(\d+))?/gi;
  let match;

  while ((match = lineCitationPattern.exec(text)) !== null) {
    const firstLine = Number(match[1]);
    const lastLine = Math.min(Number(match[2] || firstLine), firstLine + 200);
    for (let line = firstLine; line <= lastLine; line += 1) {
      citedLines.add(line);
    }
  }

  return citedLines;
};

const LineByLineAnswerReview = ({
  answer,
  feedback,
  submissionId,
  questionId,
  title = "Line-by-line review",
}) => {
  const attachment = answer?.attachment;
  const canReadAttachment = ["ok", "low_quality"].includes(
    attachment?.extraction_status
  );
  const extractedAnswer = useQuery({
    queryKey: ["answer-extracted-text", submissionId, questionId],
    queryFn: async () =>
      (
        await api.get(
          `/submissions/${submissionId}/answers/${questionId}/extracted-text`
        )
      ).data.extracted_text,
    enabled: Boolean(attachment && canReadAttachment),
  });

  const answerParts = [answer?.answer_text?.trim(), extractedAnswer.data?.trim()]
    .filter(Boolean);
  const answerText = answerParts.join("\n\n");
  const feedbackSections = feedback.map((item) =>
    splitCriterionFeedback(item)
  );
  const mistakeLines = new Set();
  const improvementLines = new Set();
  feedbackSections.forEach((section) => {
    getCitedLineNumbers(section.mistake).forEach((line) =>
      mistakeLines.add(line)
    );
    getCitedLineNumbers(section.improvement).forEach((line) =>
      improvementLines.add(line)
    );
  });
  const hasCitedLines = mistakeLines.size > 0 || improvementLines.size > 0;

  return (
    <div className="mt-3 overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-card)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-3 py-2">
        <h4 className="m-0 text-xs font-bold text-[var(--color-text)]">
          {title}
        </h4>
        <div className="flex flex-wrap items-center gap-3 text-[10px] font-medium">
          <span className="inline-flex items-center gap-1 text-[var(--color-danger)]">
            <span className="h-2.5 w-2.5 rounded-sm border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)]" />
            Mistake
          </span>
          <span className="inline-flex items-center gap-1 text-[var(--color-warning)]">
            <span className="h-2.5 w-2.5 rounded-sm border border-[var(--color-warning-border)] bg-[var(--color-warning-soft)]" />
            Correction
          </span>
        </div>
      </div>

      {answerText ? (
        <div className="max-h-64 overflow-y-auto p-2">
          {hasCitedLines ? (
            <div className="mb-2 px-2 text-[10px] text-[var(--color-text-muted)]">
              Highlighted lines are referenced by your rubric feedback.
            </div>
          ) : (
            <div className="mb-2 px-2 text-[10px] text-[var(--color-text-muted)]">
              Your feedback does not cite a specific line; review the rubric notes for details.
            </div>
          )}
          <div className="font-mono text-xs leading-relaxed">
            {answerText.split(/\r?\n/).map((line, index) => {
              const lineNumber = index + 1;
              const isMistake = mistakeLines.has(lineNumber);
              const isCorrection = improvementLines.has(lineNumber);
              const lineTone = isMistake
                ? "bg-[var(--color-danger-soft)] ring-1 ring-[var(--color-danger-border)]"
                : isCorrection
                  ? "bg-[var(--color-warning-soft)] ring-1 ring-[var(--color-warning-border)]"
                  : "";
              return (
                <div
                  key={`${lineNumber}-${line}`}
                  className={`flex min-h-[22px] gap-2 rounded-[var(--radius-xs)] px-2 py-0.5 ${lineTone}`}
                >
                  <span className="w-8 shrink-0 select-none text-right text-[var(--color-text-muted)]">
                    {lineNumber}
                  </span>
                  <span className="min-w-0 whitespace-pre-wrap break-words text-[var(--color-text)]">
                    {line || " "}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : extractedAnswer.isLoading ? (
        <p className="m-0 px-3 py-3 text-xs text-[var(--color-text-muted)]">
          Loading your document text for line-by-line review...
        </p>
      ) : extractedAnswer.isError ? (
        <p className="m-0 px-3 py-3 text-xs text-[var(--color-danger)]">
          {friendlyError(
            extractedAnswer.error,
            "Your document text could not be loaded for line-by-line review."
          )}
        </p>
      ) : attachment && !canReadAttachment ? (
        <p className="m-0 px-3 py-3 text-xs text-[var(--color-text-muted)]">
          This document did not contain readable text to show line by line. See the rubric feedback for details.
        </p>
      ) : (
        <p className="m-0 px-3 py-3 text-xs text-[var(--color-text-muted)]">
          No written answer was submitted, so there are no answer lines to highlight. See the rubric feedback for the reason and correction.
        </p>
      )}
    </div>
  );
};

const EXTRACTION_NOTE = {
  ok: null,
  no_text:
    "We couldn't read any text in this file, so it wasn't scored.",
  unsupported:
    "This file type isn't supported, so it wasn't scored.",
  too_large:
    "This file was too large, so it wasn't scored.",
  failed:
    "We couldn't open this file, so it wasn't scored.",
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
  const location = useLocation();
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
  const [queueFilter, setQueueFilter] = useState("All");
  const [queueQuery, setQueueQuery] = useState("");
  const [queueSelectedId, setQueueSelectedId] = useState(null);
  const [queueNote, setQueueNote] = useState("");
  const [queueCriteria, setQueueCriteria] = useState([]);
  const [queueActionError, setQueueActionError] = useState("");
  const [queueDownloading, setQueueDownloading] = useState(false);
  const [resultsQuery, setResultsQuery] = useState("");
  const [resultsFilter, setResultsFilter] = useState("All");
  const [resultsSort, setResultsSort] = useState("score");
  const [resultsSortDesc, setResultsSortDesc] = useState(true);
  const [draftCriterionScores, setDraftCriterionScores] = useState({});
  const [expandedCriterionFeedback, setExpandedCriterionFeedback] = useState({});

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
    refetch: refetchMySubmissions,
  } = useQuery({
    queryKey: ["my-submissions", "my-results"],
    staleTime: 0,
    refetchOnMount: "always",
    refetchInterval: (query) =>
      query.state.data?.some(isAwaitingMarks)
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
          status: available.state === "submitted" ? "submitted" : "evaluated",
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
      refetchInterval: (query) =>
        isStudent && isAwaitingMarks(query.state.data) ? 4000 : false,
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
    refetchInterval: (query) => (isStudent && !query.state.data ? 4000 : false),
  });

  const { data: queue = [], isLoading: queueLoading, error: queueError } = useQuery({
    queryKey: ["teacher-evaluation-queue"],
    queryFn: async () => {
      const [examQueue, assignmentQueue] = await Promise.all([
        api.get("/submissions/queue"),
        api.get("/assignments/evaluation/queue"),
      ]);
      const normalizedAssignments = (assignmentQueue.data || []).map((submission) => ({
        ...submission,
        assessment_type: "assignment",
        exam: null,
      }));
      return [
        ...(examQueue.data || []).map((submission) => ({ ...submission, assessment_type: "exam" })),
        ...normalizedAssignments,
      ];
    },
    enabled: isTeacher,
    refetchInterval: 15000,
  });

  const selectedQueueSubmission =
    queue.find((submission) => submission.id === queueSelectedId) || null;

  const { data: queueAssignmentSubmission } = useQuery({
    queryKey: ["queue-assignment-submission", queueSelectedId],
    queryFn: async () => (
      await api.get(`/assignments/submissions/${queueSelectedId}`)
    ).data,
    enabled: Boolean(
      queueSelectedId && selectedQueueSubmission?.assessment_type === "assignment"
    ),
  });

  const { data: queueEvaluation } = useQuery({
    queryKey: ["queue-evaluation", queueSelectedId, selectedQueueSubmission?.assessment_type],
    queryFn: async () => {
      const prefix = selectedQueueSubmission?.assessment_type === "assignment"
        ? "/assignments/submissions"
        : "/submissions";
      return (await api.get(`${prefix}/${queueSelectedId}/evaluation`)).data;
    },
    enabled: Boolean(queueSelectedId && selectedQueueSubmission),
    refetchInterval:
      selectedQueueSubmission?.assessment_type === "assignment" &&
      selectedQueueSubmission.status === "submitted"
        ? 3000
        : false,
  });

  useEffect(() => {
    if (!queueSelectedId && queue.length > 0) {
      setQueueSelectedId(queue[0].id);
    }
  }, [queue, queueSelectedId]);

  useEffect(() => {
    const selectedQuestion = questions[activeQuestionIndex];
    if (!selectedQuestion?.rubrics || !evaluation?.criterion_scores) return;
    setDraftCriterionScores(
      Object.fromEntries(
        selectedQuestion.rubrics.map((rubric) => {
          const score = evaluation.criterion_scores.find(
            (item) => item.criterion_id === rubric.id
          );
          return [rubric.id, Number(score?.score ?? 0)];
        })
      )
    );
  }, [activeQuestionIndex, questions, evaluation]);

  useEffect(() => {
    setQueueNote(queueEvaluation?.feedback_note || queueEvaluation?.override_reason || queueEvaluation?.review_reason || "");
    const scores = queueEvaluation?.criterion_scores || [];
    if (selectedQueueSubmission?.assessment_type === "assignment") {
      const criteria = selectedQueueSubmission.assignment?.criteria || [];
      const gradingFailed = selectedQueueSubmission.status === "grading_failed";
      setQueueCriteria(criteria.map((criterion) => {
        const score = scores.find((item) => item.criterion_id === criterion.id);
        return {
          ...criterion,
          criterion_id: criterion.id,
          maxPoints: criterion.marks,
          awardedPoints: score?.score ?? (gradingFailed ? null : 0),
          feedback: score?.feedback?.trim() || (
            gradingFailed
              ? "This criterion was not evaluated. Retry grading to generate marks and feedback."
              : "AI feedback is not available for this criterion. Review the uploaded document before finalizing the mark."
          ),
        };
      }));
    } else {
      setQueueCriteria(scores.map((criterion) => ({
        ...criterion,
        awardedPoints: criterion.score ?? 0,
      })));
    }
  }, [queueSelectedId, queueEvaluation, selectedQueueSubmission]);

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

  const queueApproveMutation = useMutation({
    mutationFn: async ({ submissionId, score, reason, assessmentType, unchanged, criterionScores }) => {
      if (assessmentType === "assignment" && unchanged) {
        return (await api.post(`/assignments/submissions/${submissionId}/approve`)).data;
      }
      const prefix = assessmentType === "assignment"
        ? "/assignments/submissions"
        : "/submissions";
      return (
        await api.post(`${prefix}/${submissionId}/override`, {
          total_score: parseFloat(score),
          override_reason: reason,
          criterion_scores: criterionScores,
        })
      ).data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["teacher-evaluation-queue"] });
      queryClient.invalidateQueries({ queryKey: ["queue-evaluation", queueSelectedId] });
      queryClient.invalidateQueries({ queryKey: ["teacher-overview"] });
    },
  });

  const queueRegradeMutation = useMutation({
    mutationFn: async (submissionId) => (
      await api.post(`/assignments/submissions/${submissionId}/regrade`)
    ).data,
    onSuccess: () => {
      setQueueActionError("");
      queryClient.invalidateQueries({ queryKey: ["teacher-evaluation-queue"] });
      queryClient.invalidateQueries({ queryKey: ["queue-evaluation", queueSelectedId] });
      queryClient.invalidateQueries({ queryKey: ["queue-assignment-submission", queueSelectedId] });
    },
    onError: (err) => {
      setQueueActionError(
        friendlyError(err, "Automatic grading could not be restarted. Please try again.")
      );
    },
  });

  const handleQueueDocumentDownload = async () => {
    if (!selectedQueueSubmission?.id) return;
    setQueueDownloading(true);
    setQueueActionError("");
    try {
      const res = await api.get(
        `/assignments/submissions/${selectedQueueSubmission.id}/document`,
        { responseType: "blob" }
      );
      const disposition = res.headers?.["content-disposition"] || "";
      const filenameMatch = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
      const filename = filenameMatch
        ? decodeURIComponent(filenameMatch[1])
        : selectedQueueSubmission.document?.filename || "submission";
      const url = window.URL.createObjectURL(res.data);
      const link = window.document.createElement("a");
      link.href = url;
      link.download = filename;
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setQueueActionError(
        friendlyError(err, "The student's uploaded file could not be downloaded.")
      );
    } finally {
      setQueueDownloading(false);
    }
  };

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
        friendlyError(err, "We couldn't update the score. Please try again.")
      );
    },
  });

  const saveQuestionMutation = useMutation({
    mutationFn: async ({ criterionScores, totalScore, reason }) => {
      const res = await api.post(`/submissions/${selectedSubmissionId}/override`, {
        total_score: totalScore,
        override_reason: reason,
        criterion_scores: criterionScores,
      });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["evaluation", selectedSubmissionId],
      });
      queryClient.invalidateQueries({
        queryKey: ["submission-detail", selectedSubmissionId],
      });
      queryClient.invalidateQueries({
        queryKey: ["exam-submissions", activeExamId],
      });
    },
  });

  const handleSaveQuestionScore = () => {
    const activeQuestion = questions[activeQuestionIndex];
    if (!activeQuestion || activeQuestion.question_type !== "subjective") return;

    const activeSubjEvals =
      evaluation?.criterion_scores?.filter((score) =>
        activeQuestion.rubrics?.some((rubric) => rubric.id === score.criterion_id)
      ) || [];

    const oldQuestionScore = activeSubjEvals.reduce(
      (sum, item) => sum + Number(item.score || 0),
      0
    );
    const criterionScores = activeQuestion.rubrics.map((rubric) => ({
      criterion_id: rubric.id,
      score: Math.min(
        Number(rubric.marks),
        Math.max(0, Number(draftCriterionScores[rubric.id] ?? 0))
      ),
    }));
    const newQuestionScore = criterionScores.reduce(
      (sum, item) => sum + item.score,
      0
    );
    const totalScore = Math.max(
      0,
      Number(evaluation?.total_score || activeSubmissionObj?.total_score || 0) -
        oldQuestionScore +
        newQuestionScore
    );

    saveQuestionMutation.mutate({
      criterionScores,
      totalScore,
      reason: `Teacher adjusted criterion scores for Question ${activeQuestionIndex + 1}.`,
    });
  };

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
    const evaluationSummary = activeSubjEvals
      .map((criterion) => criterion.feedback)
      .filter(Boolean)
      .join(" ") ||
      activeMcqEval?.explanation ||
      evaluation?.review_reason ||
      (activeQuestion?.question_type === "subjective" && activeSubjEvals.length === 0
        ? "Criterion-level feedback is not available for this question. This result may need teacher review."
        : "No detailed evaluation feedback is available for this question.");

    const provisionalForStudent = !isTeacher && isProvisional(activeSubmissionObj);
    const isPending = activeSubmissionObj?.status !== "evaluated" && !provisionalForStudent;
    const gradingFailed = activeSubmissionObj?.status === "grading_failed";
    const needsReview = Boolean(evaluation?.needs_review);
    const isAwaitingTeacherReview =
      activeSubmissionObj?.status === "submitted" &&
      (activeSubmissionObj.total_score != null || Boolean(activeSubmissionObj.awaiting_review));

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
            {(activeSubmissionObj?.status === "evaluated" || provisionalForStudent) &&
              activeSubmissionObj.total_score !== null && (
                <div className="inline-flex items-baseline gap-2">
                  <span className="text-xs font-medium text-[var(--color-text-muted)]">
                    Score
                  </span>
                  <span className="text-base font-bold text-[var(--color-text)] tabular-nums">
                    {activeSubmissionObj.total_score}
                  </span>
                  <span className="text-xs text-[var(--color-text-muted)] tabular-nums">
                    / {exam?.total_marks}
                  </span>
                </div>
              )}
            {isPending && !gradingFailed && (
              <Badge tone={isAwaitingTeacherReview ? "warning" : "info"}>
                {isAwaitingTeacherReview ? "Being reviewed" : "AI grading"}
              </Badge>
            )}
            {gradingFailed && <SubmissionStatusBadge status="grading_failed" />}
            {needsReview && !provisionalForStudent && (
              <SubmissionStatusBadge status="evaluated" needsReview />
            )}
            {!isTeacher && !isPending && !gradingFailed && (
              <SubmissionStatusBadge status="evaluated" forStudent provisional={provisionalForStudent} />
            )}
          </div>
        </Card>

        {provisionalForStudent && (
          <ErrorNotice
            tone="info"
            compact
            message="Provisional result: these marks were awarded by AI and are awaiting your teacher's approval. They may change."
          />
        )}

        {isTeacher && !isPending && (
          <Card
            padding="sm"
            className="border-l-4 border-l-[var(--color-primary)] bg-[var(--color-card)]"
          >
            <div className="flex flex-col gap-3">
              <div>
                <h2 className="m-0 text-sm font-bold text-[var(--color-text)]">
                  Marks change / grade override
                </h2>
                <p className="mb-0 mt-1 text-xs text-[var(--color-text-muted)]">
                  Adjust the final score and add a short reason for the change.
                </p>
              </div>

              {overrideError && (
                <ErrorNotice message={overrideError} compact />
              )}
              {overrideMutation.isSuccess && (
                <ErrorNotice
                  tone="success"
                  message="Adjusted grade saved!"
                  compact
                />
              )}

              <form
                onSubmit={handleOverrideSubmit}
                noValidate
                className="grid grid-cols-1 items-end gap-3 md:grid-cols-[minmax(150px,0.7fr)_minmax(240px,1.5fr)_auto]"
              >
                <FormField
                  label="Adjusted final score"
                  htmlFor="override-final-score"
                  error={overrideFieldErrors.score}
                >
                  <Input
                    id="override-final-score"
                    ref={overrideRefs.score}
                    type="number"
                    min="0"
                    max={exam?.total_marks}
                    step="0.1"
                    placeholder={`Out of ${exam?.total_marks ?? "total marks"}`}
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
                  label="Justification / reason"
                  htmlFor="override-final-reason"
                  error={overrideFieldErrors.reason}
                >
                  <Input
                    id="override-final-reason"
                    ref={overrideRefs.reason}
                    type="text"
                    placeholder="Why are you adjusting this grade?"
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
                  />
                </FormField>
                <Button
                  type="submit"
                  size="sm"
                  loading={overrideMutation.isPending}
                  className="mb-0.5"
                >
                  {overrideMutation.isPending ? "Saving..." : "Save override"}
                </Button>
              </form>
            </div>
          </Card>
        )}

        {gradingFailed && (
          <div className="p-4 rounded-[var(--radius-md)] bg-[var(--color-danger-soft)] border border-[var(--color-danger-border)] text-[var(--color-danger)] text-sm flex items-start gap-3">
            <AlertTriangle size={18} className="shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <strong className="font-semibold">
                Grading didn't finish.
              </strong>{" "}
              No score has been given yet.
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
                        "We couldn't restart grading. Please try again."
                      )}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {needsReview && isTeacher && (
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
                {isAwaitingTeacherReview
                  ? "Exam being reviewed"
                  : "AI is grading your exam"}
              </h2>
              <p className="text-sm text-[var(--color-text-muted)] mt-1.5 mb-0 max-w-md leading-relaxed">
                {isAwaitingTeacherReview
                  ? "AI has checked your attempt. Your teacher is reviewing the result, and your final score will appear here after approval."
                  : "Your attempt was submitted and is being checked. The result will appear here when grading is complete."}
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
          <ErrorNotice message="We couldn't load the feedback. Please try again." />
        ) : (
          <div className="plixor-grid-3pane h-auto xl:h-[calc(100vh-205px)]">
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

                      {isStudent &&
                        activeQuestion.question_type === "subjective" && (
                          <LineByLineAnswerReview
                            answer={activeStudAns}
                            feedback={activeSubjEvals.map(
                              (criterion) => criterion.feedback
                            )}
                            submissionId={selectedSubmissionId}
                            questionId={activeQuestion.id}
                          />
                        )}

                      {activeStudAns?.attachment && (
                        <AttachedDocument
                          attachment={activeStudAns.attachment}
                          submissionId={selectedSubmissionId}
                          questionId={activeQuestion.id}
                        />
                      )}
                    </div>

                    {isTeacher &&
                    activeQuestion.question_type === "subjective" ? (
                      <LineByLineAnswerReview
                        answer={activeStudAns}
                        feedback={activeSubjEvals.map(
                          (criterion) => criterion.feedback
                        )}
                        submissionId={selectedSubmissionId}
                        questionId={activeQuestion.id}
                        title="Mistake highlights"
                      />
                    ) : activeQuestion.model_answer ? (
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
                    ) : null}
                  </div>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center p-8 text-sm text-[var(--color-text-muted)]">
                  Select a question to view answer sheet.
                </div>
              )}
            </Card>

            <Card padding="none" className="flex flex-col overflow-hidden">
              <div className="px-5 py-3.5 bg-[var(--color-surface-subtle)] border-b border-[var(--color-border)] flex items-center justify-between gap-3">
                <h2 className="text-[13.5px] font-semibold text-[var(--color-text)] m-0">
                  Rubric & feedback
                </h2>
                <span className="font-mono tabular-nums text-[12px] font-semibold px-2 py-0.5 rounded border border-[var(--color-border)] bg-[var(--color-card)] whitespace-nowrap">
                  {activeQuestionScore.toFixed(1)} / {activeQuestion?.marks} pts
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-5">
                {(activeQuestion?.question_type !== "subjective" ||
                  !activeSubjEvals.some((criterion) => criterion.feedback)) && (
                  <div className="p-3.5 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)] text-[13px] text-[var(--color-text-secondary)]">
                    <p className="text-[11.5px] font-semibold text-[var(--color-text)] mb-1 mt-0">
                      Evaluation summary
                    </p>
                    {evaluationSummary}
                  </div>
                )}

                {activeQuestion?.question_type === "subjective" && (
                  <div>
                    <div className="flex flex-col gap-2.5">
                      {activeQuestion.rubrics &&
                      activeQuestion.rubrics.length > 0
                        ? activeQuestion.rubrics.map((rub) => {
                            const evalScore = activeSubjEvals.find(
                              (c) => c.criterion_id === rub.id
                            );
                            const isApplied = evalScore !== undefined;
                            const scoreValue = evalScore?.score ?? 0;
                            const feedbackSections = splitCriterionFeedback(evalScore?.feedback);
                            const draftScoreValue = isTeacher
                              ? Number(draftCriterionScores[rub.id] ?? scoreValue)
                              : scoreValue;
                            const hasScore = evalScore !== undefined;
                            const maxMarks = Number(rub.marks);
                            const ratio = hasScore && maxMarks > 0
                              ? Math.min(1, Math.max(0, draftScoreValue / Number(rub.marks)))
                              : 0;
                            const hasDeduction = hasScore && scoreValue < maxMarks;

                            return (
                              <div
                                key={rub.id}
                                className="p-4 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-card)] space-y-3"
                              >
                                <div className="flex items-start justify-between gap-3">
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
                                  <span
                                    className={`text-xs font-bold tabular-nums whitespace-nowrap shrink-0 px-2 py-1 rounded-[var(--radius-sm)] border ${
                                      !hasScore
                                        ? "text-[var(--color-text-muted)] border-[var(--color-border)] bg-[var(--color-card)]"
                                        : hasDeduction
                                          ? "text-[var(--color-danger)] border-[var(--color-danger-border)] bg-[var(--color-danger-soft)]"
                                          : "text-[var(--color-success)] border-[var(--color-success-border)] bg-[var(--color-success-soft)]"
                                    }`}
                                  >
                                    {isTeacher ? (
                                      <span className="inline-flex items-center gap-1">
                                        <input
                                          type="number"
                                          step="0.5"
                                          min="0"
                                          max={rub.marks}
                                          value={draftCriterionScores[rub.id] ?? scoreValue}
                                          onChange={(event) => {
                                            const value = Math.min(
                                              Number(rub.marks),
                                              Math.max(0, Number(event.target.value) || 0)
                                            );
                                            setDraftCriterionScores((current) => ({
                                              ...current,
                                              [rub.id]: value,
                                            }));
                                          }}
                                          aria-label={`Marks for ${rub.criterion_name}`}
                                          className="w-12 h-7 px-1 text-right rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-card)] text-[12px] tabular-nums"
                                        />
                                        / {rub.marks}
                                      </span>
                                    ) : (
                                      `${hasScore ? scoreValue.toFixed(1) : "—"} / ${rub.marks}`
                                    )}
                                  </span>
                                </div>

                                <div className="mt-2.5 h-1.5 w-full rounded-full bg-[var(--color-surface-subtle)] overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      hasDeduction
                                        ? "bg-[var(--color-danger)]"
                                        : "bg-[var(--color-success)]"
                                    }`}
                                    style={{ width: `${Math.round(ratio * 100)}%` }}
                                  />
                                </div>

                                {isApplied && evalScore.feedback && (
                                  <div className="mt-2.5 space-y-2">
                                    {isTeacher && (
                                      <div className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                                        {getBriefCriterionFeedback(feedbackSections, evalScore.feedback)}
                                        <button
                                          type="button"
                                          className="ml-1 font-semibold text-[var(--color-primary)] hover:underline"
                                          onClick={() =>
                                            setExpandedCriterionFeedback((current) => ({
                                              ...current,
                                              [rub.id]: !current[rub.id],
                                            }))
                                          }
                                        >
                                          {expandedCriterionFeedback[rub.id]
                                            ? "Show less"
                                            : "More"}
                                        </button>
                                      </div>
                                    )}
                                    {(!isTeacher || expandedCriterionFeedback[rub.id]) && (
                                      <>
                                        {feedbackSections.strength && (
                                          <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--color-success-soft)] text-[var(--color-success)] text-xs flex items-start gap-2 leading-relaxed">
                                            <Check size={13} className="shrink-0 mt-0.5" />
                                            <span><strong>What went well: </strong><span className="text-[var(--color-text-secondary)]">{feedbackSections.strength}</span></span>
                                          </div>
                                        )}
                                        {feedbackSections.mistake && (
                                          <div className="p-2.5 rounded-[var(--radius-sm)] border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] text-xs text-[var(--color-danger)] flex items-start gap-2 leading-[1.55]">
                                            <AlertCircle size={13} className="shrink-0 mt-0.5" />
                                            <span>
                                              <strong>Why marks were deducted: </strong>
                                              <span className="text-[var(--color-text-secondary)]">{feedbackSections.mistake}</span>
                                            </span>
                                          </div>
                                        )}
                                        {feedbackSections.improvement && (
                                          <div className="p-2.5 rounded-[var(--radius-sm)] border border-[var(--color-warning-border)] bg-[var(--color-warning-soft)] text-xs text-[var(--color-warning)] flex items-start gap-2 leading-[1.55]">
                                            <Lightbulb size={13} className="shrink-0 mt-0.5" />
                                            <span>
                                              <strong>How to improve: </strong>
                                              <span className="text-[var(--color-text-secondary)]">{feedbackSections.improvement}</span>
                                            </span>
                                          </div>
                                        )}
                                        {!feedbackSections.strength && !feedbackSections.mistake && !feedbackSections.improvement && (
                                          <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--color-card)] border border-[var(--color-border)] text-xs text-[var(--color-text-secondary)] flex items-start gap-2 leading-relaxed">
                                            <MessageSquare size={12} className="text-[var(--color-primary)] shrink-0 mt-0.5" />
                                            <span>{evalScore.feedback}</span>
                                          </div>
                                        )}
                                      </>
                                    )}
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

                {isTeacher && activeQuestion?.question_type === "subjective" && (
                  <div className="pt-3 border-t border-[var(--color-border)] flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      loading={saveQuestionMutation.isPending}
                      onClick={handleSaveQuestionScore}
                      disabled={saveQuestionMutation.isPending}
                    >
                      <Check size={14} />
                      Save Q{activeQuestionIndex + 1} score
                    </Button>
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
        ) : isMissingStudentRecord(mySubmissionsError) ? (
          <EmptyState preset="noSection" onAction={refetchMySubmissions} />
        ) : mySubmissionsError ? (
          <ErrorNotice
            message="We couldn't load your results. Please try again."
            onRetry={() => refetchMySubmissions()}
          />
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
                    <SubmissionStatusBadge status={sub.status} forStudent provisional={isProvisional(sub)} />
                  </TableCell>
                  <TableCell numeric className="font-bold">
                    {(sub.status === "evaluated" || isProvisional(sub)) && sub.total_score !== null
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
          <EmptyState preset="myResults" onAction={() => navigate("/exams")} />
        )}
      </div>
    );
  }

  if (isTeacher && activeExamId) {
    const evaluatedScores = examSubmissions
      .filter((submission) => submission.status === "evaluated" && submission.total_score != null)
      .map((submission) => Number(submission.total_score));
    const classAverage = evaluatedScores.length
      ? (evaluatedScores.reduce((sum, score) => sum + score, 0) / evaluatedScores.length).toFixed(1)
      : "—";
    const highestScore = evaluatedScores.length ? Math.max(...evaluatedScores) : "—";
    const evaluatedCount = evaluatedScores.length;
    const integrityFlags = examSubmissions.reduce(
      (sum, submission) => sum + Number(submission.warning_count || 0),
      0
    );

    const visibleResults = examSubmissions
      .filter((submission) => {
        const query = resultsQuery.trim().toLowerCase();
        const matchesQuery =
          !query ||
          submission.student?.user?.full_name?.toLowerCase().includes(query) ||
          String(submission.student?.roll_number || "").toLowerCase().includes(query);
        const matchesFilter =
          resultsFilter === "All" ||
          (resultsFilter === "Flagged" && submission.warning_count > 0) ||
          (resultsFilter === "Pending" && submission.status !== "evaluated") ||
          (resultsFilter === "Top" && Number(submission.total_score || 0) >= Number(exam?.total_marks || 0) * 0.8);
        return matchesQuery && matchesFilter;
      })
      .sort((a, b) => {
        let comparison = 0;
        if (resultsSort === "name") {
          comparison = String(a.student?.user?.full_name || "").localeCompare(String(b.student?.user?.full_name || ""));
        } else if (resultsSort === "warnings") {
          comparison = Number(a.warning_count || 0) - Number(b.warning_count || 0);
        } else {
          comparison = Number(a.total_score || 0) - Number(b.total_score || 0);
        }
        return resultsSortDesc ? -comparison : comparison;
      });

    const toggleResultsSort = (column) => {
      if (resultsSort === column) setResultsSortDesc((current) => !current);
      else {
        setResultsSort(column);
        setResultsSortDesc(column !== "name");
      }
    };

    const exportResultsCsv = () => {
      const rows = [
        ["Student Name", "Roll Number", "Warnings", "Status", "Score", "Total Marks"],
        ...visibleResults.map((submission) => [
          submission.student?.user?.full_name || "",
          submission.student?.roll_number || "",
          String(submission.warning_count || 0),
          submission.status,
          submission.total_score == null ? "" : String(submission.total_score),
          String(exam?.total_marks || 0),
        ]),
      ];
      const csv = rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(",")).join("\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `${String(exam?.title || "exam-results").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-results.csv`;
      link.click();
      URL.revokeObjectURL(url);
    };

    return (
      <div className="flex flex-col gap-5 animate-fade-in">
        <div>
          <button
            type="button"
            onClick={() => {
              setSelectedExamId(null);
              navigate("/results");
            }}
            className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-text-muted)] hover:text-[var(--color-primary)] cursor-pointer transition-colors"
          >
            <ChevronLeft size={16} />
            All exam reports
          </button>

          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1
                className="text-2xl sm:text-3xl font-bold text-[var(--color-text)] m-0 tracking-tight"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {exam?.title || "Exam Submissions"}
              </h1>
              <p className="text-sm text-[var(--color-text-muted)] mt-2 mb-0">
                {exam?.subject ? `${exam.subject} · ` : ""}Total weight {exam?.total_marks || 0} pts
              </p>
            </div>
            <Button
              size="sm"
              onClick={exportResultsCsv}
              disabled={visibleResults.length === 0}
              className="btn-fx-static h-9 shrink-0 px-3 text-xs"
            >
              <Download size={14} />
              Export CSV
            </Button>
          </div>
        </div>

        <Card padding="none" className="overflow-hidden">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--color-border)]">
            {[
              ["Class average", `${classAverage}${exam?.total_marks ? ` / ${exam.total_marks}` : ""}`],
              ["Highest score", `${highestScore}${exam?.total_marks ? ` / ${exam.total_marks}` : ""}`],
              ["Evaluated", `${evaluatedCount} / ${examSubmissions.length}`],
              ["Integrity flags", String(integrityFlags)],
            ].map(([label, value]) => (
              <div
                key={label}
                className="flex min-h-[96px] flex-col justify-center px-5 py-4"
              >
                <div className="mb-1.5 text-xs font-medium text-[var(--color-text-muted)]">
                  {label}
                </div>
                <div
                  className="text-2xl font-bold leading-none tabular-nums text-[var(--color-text)]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {value}
                </div>
              </div>
            ))}
          </div>
        </Card>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <FilterTabs
            label="Filter exam results"
            value={resultsFilter}
            onChange={setResultsFilter}
            items={[
              { value: "All", label: "All" },
              { value: "Flagged", label: "Flagged" },
              { value: "Pending", label: "Pending" },
              {
                value: "Top",
                label: "Top scorers",
                count: examSubmissions.filter((submission) => Number(submission.total_score || 0) >= Number(exam?.total_marks || 0) * 0.8).length,
              },
            ]}
            className="self-start"
          />

          <label className="relative block w-full md:w-72">
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none"
            />
            <Input
              value={resultsQuery}
              onChange={(event) => setResultsQuery(event.target.value)}
              placeholder="Search student or roll number..."
              className="pl-9"
            />
          </label>
        </div>

        {examSubmissionsLoading ? (
          <LoadingState label="Loading submissions..." />
        ) : examSubmissionsError ? (
          <ErrorNotice message="We couldn't load the submissions. Please try again." />
        ) : examSubmissions.length > 0 ? (
          <Table>
            <TableHead>
              <tr>
                <TableHeader>
                  <button type="button" onClick={() => toggleResultsSort("name")} className="inline-flex items-center gap-1 cursor-pointer">
                    Student name <ArrowUpDown size={12} />
                  </button>
                </TableHeader>
                <TableHeader>Roll Number</TableHeader>
                <TableHeader>
                  <button type="button" onClick={() => toggleResultsSort("warnings")} className="inline-flex items-center gap-1 cursor-pointer">
                    Warnings <ArrowUpDown size={12} />
                  </button>
                </TableHeader>
                <TableHeader>Status</TableHeader>
                <TableHeader>
                  <button type="button" onClick={() => toggleResultsSort("score")} className="inline-flex items-center gap-1 cursor-pointer">
                    Score <ArrowUpDown size={12} />
                  </button>
                </TableHeader>
                <TableHeader align="right" />
              </tr>
            </TableHead>
            <TableBody>
              {visibleResults.map((sub) => (
                <TableRow
                  key={sub.id}
                  onClick={() => setSelectedSubmissionId(sub.id)}
                >
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] flex items-center justify-center text-xs font-bold shrink-0">
                        {String(sub.student?.user?.full_name || "Student")
                          .split(" ")
                          .map((part) => part[0])
                          .join("")
                          .slice(0, 2)
                          .toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--color-text)] truncate">
                          {sub.student?.user?.full_name || "Student"}
                        </div>
                        <div className="text-xs text-[var(--color-text-muted)] mt-0.5">
                          Submission #{sub.id}
                        </div>
                      </div>
                    </div>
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
                  <TableCell numeric>
                    {sub.total_score !== null ? (
                      <div className="min-w-24">
                        <div className="font-bold text-[var(--color-text)]">
                          {sub.total_score} / {exam?.total_marks}
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-surface-subtle)]">
                          <div
                            className="h-full rounded-full bg-[var(--color-primary)]"
                            style={{
                              width: `${Math.min(100, Math.max(0, Number(exam?.total_marks) ? (Number(sub.total_score) / Number(exam.total_marks)) * 100 : 0))}%`,
                            }}
                          />
                        </div>
                      </div>
                    ) : (
                      "—"
                    )}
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
          <EmptyState preset="examSubmissions" />
        )}
      </div>
    );
  }

  if (isTeacher && location.pathname.startsWith("/submissions")) {
    const visibleQueue = queue.filter((submission) => {
      const query = queueQuery.trim().toLowerCase();
      const matchesQuery =
        !query ||
        submission.student?.user?.full_name?.toLowerCase().includes(query) ||
        String(submission.student?.roll_number || "").toLowerCase().includes(query) ||
        submission.exam?.title?.toLowerCase().includes(query) ||
        submission.assignment?.title?.toLowerCase().includes(query);
      const matchesFilter =
        queueFilter === "All" ||
        (queueFilter === "Pending Review" &&
          ["submitted", "grading_failed"].includes(submission.status)) ||
        (queueFilter === "Evaluated" && submission.status === "evaluated");
      return matchesQuery && matchesFilter;
    });

    const queueAnswerText = (selectedQueueSubmission?.answers || [])
      .map((answer) => answer.answer_text)
      .filter(Boolean)
      .join("\n\n");

    const queueTotal = queueCriteria.reduce(
      (sum, criterion) => sum + Number(criterion.awardedPoints || 0),
      0
    );
    const queueIsAssignment = selectedQueueSubmission?.assessment_type === "assignment";
    const queueOriginalScores = new Map(
      (queueEvaluation?.criterion_scores || []).map((item) => [item.criterion_id, Number(item.score || 0)])
    );
    const queueScoreChange = queueCriteria.reduce(
      (sum, criterion) =>
        sum + Number(criterion.awardedPoints || 0) - (queueOriginalScores.get(criterion.criterion_id) || 0),
      0
    );
    const queueEdited = queueCriteria.some(
      (criterion) =>
        Number(criterion.awardedPoints || 0) !== (queueOriginalScores.get(criterion.criterion_id) || 0)
    );
    const queueMaxTotal = Number(
      (queueIsAssignment
        ? selectedQueueSubmission?.assignment?.total_marks
        : selectedQueueSubmission?.exam?.total_marks) || 0
    );
    const queueRubricMax = queueCriteria.reduce(
      (sum, criterion) => sum + Number(criterion.maxPoints || 0),
      0
    );
    let queueFinalScore = Number(selectedQueueSubmission?.total_score || 0);
    if (queueEdited) {
      if (!queueIsAssignment) {
        queueFinalScore += queueScoreChange;
      } else if (queueRubricMax > 0) {
        queueFinalScore = (queueTotal / queueRubricMax) * queueMaxTotal;
      }
    }
    queueFinalScore = Math.round(Math.max(0, Math.min(queueFinalScore, queueMaxTotal || queueFinalScore)) * 100) / 100;
    const queueGradingFailed =
      selectedQueueSubmission?.assessment_type === "assignment" &&
      selectedQueueSubmission.status === "grading_failed";
    const queueEvaluationPending =
      selectedQueueSubmission?.status === "submitted" &&
      !queueEvaluation;
    const queueHasEvaluation =
      Boolean(queueEvaluation) &&
      (
        selectedQueueSubmission?.assessment_type !== "assignment" ||
        Boolean(queueEvaluation.criterion_scores?.length)
      );
    const queueCanFinalize =
      queueHasEvaluation && !queueGradingFailed && !queueEvaluationPending;
    const queueExtractedText = queueAssignmentSubmission?.document?.extracted_text || "";
    const queueFeedbackSections = queueCriteria.map((criterion) =>
      splitCriterionFeedback(criterion.feedback)
    );
    const queueMistakeLines = new Set();
    const queueImprovementLines = new Set();
    queueFeedbackSections.forEach((section) => {
      getCitedLineNumbers(section.mistake).forEach((line) => queueMistakeLines.add(line));
      getCitedLineNumbers(section.improvement).forEach((line) => queueImprovementLines.add(line));
    });

    return (
      <div className="space-y-6 animate-fade-in">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1
              className="text-2xl sm:text-3xl font-bold text-[var(--color-text)] m-0 tracking-tight"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Evaluation Queue
            </h1>
            <p className="hidden sm:block text-sm text-[var(--color-text-muted)] mt-1 mb-0">
              Inspect student responses, verify criterion-level marks, and approve final grades.
            </p>
          </div>

          <FilterTabs
            label="Filter evaluation queue"
            value={queueFilter}
            onChange={setQueueFilter}
            items={["All", "Pending Review", "Evaluated"]}
            className="self-start"
          />
        </div>

        <div className="grid lg:grid-cols-12 gap-5 items-start">
          <aside className="lg:col-span-4 bg-[var(--color-card)] border border-[var(--color-border)] rounded-[var(--radius-lg)] overflow-hidden shadow-[var(--shadow-sm)]">
            <div className="p-3 border-b border-[var(--color-border)]">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
                <input
                  value={queueQuery}
                  onChange={(event) => setQueueQuery(event.target.value)}
                  placeholder="Search student, exam or assignment..."
                  className="w-full h-9 pl-8 pr-3 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-[13px] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:bg-[var(--color-card)] focus:border-[var(--color-primary)]"
                />
              </div>
            </div>

            <div className="divide-y divide-[var(--color-border)]">
              {queueLoading ? (
                <div className="py-12 px-4 text-center text-[13px] text-[var(--color-text-muted)]">Loading queue...</div>
              ) : queueError ? (
                <div className="py-10 px-4 text-center"><ErrorNotice message="The evaluation queue could not be loaded." compact /></div>
              ) : visibleQueue.length === 0 ? (
                <div className="py-12 px-4 text-center text-[13px] text-[var(--color-text-muted)]">No submissions in this queue.</div>
              ) : visibleQueue.map((submission) => {
                const active = submission.id === selectedQueueSubmission?.id;
                return (
                  <button
                    key={submission.id}
                    type="button"
                    onClick={() => {
                      setQueueSelectedId(submission.id);
                      setQueueActionError("");
                    }}
                    className={`w-full text-left p-4 transition-colors cursor-pointer border-0 ${
                      active
                        ? "bg-[var(--color-primary-soft)]"
                        : "bg-[var(--color-card)] hover:bg-[var(--color-surface-subtle)]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className={`text-[13.5px] font-semibold truncate ${active ? "text-[var(--color-primary)]" : "text-[var(--color-text)]"}`}>
                          {submission.student?.user?.full_name || "Student"}
                        </p>
                        <p className="text-[11.5px] text-[var(--color-text-muted)] mt-0.5 tabular-nums">
                          {submission.student?.roll_number || "—"}
                        </p>
                      </div>
                      <span className="text-[13px] font-semibold text-[var(--color-text)] shrink-0 tabular-nums">
                        {submission.total_score ?? "—"} / {(submission.assignment?.total_marks ?? submission.exam?.total_marks) ?? "—"}
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <span className="text-[12px] text-[var(--color-text-muted)] truncate">{submission.assignment?.title || submission.exam?.title}</span>
                      <SubmissionStatusBadge status={submission.status} />
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {selectedQueueSubmission ? (
            <section className="lg:col-span-8 bg-[var(--color-card)] border border-[var(--color-border)] rounded-[var(--radius-lg)] overflow-hidden shadow-[var(--shadow-sm)]">
              <div className="px-5 sm:px-6 py-4 border-b border-[var(--color-border)] flex flex-wrap items-center justify-between gap-4 bg-[var(--color-surface-subtle)]">
                <div className="min-w-0">
                  <h2 className="text-[17px] font-semibold text-[var(--color-text)] m-0">
                    {selectedQueueSubmission.student?.user?.full_name || "Student"}
                  </h2>
                  <p className="text-[12.5px] text-[var(--color-text-muted)] mt-0.5 mb-0">
                    <span className="tabular-nums">{selectedQueueSubmission.student?.roll_number}</span> · {selectedQueueSubmission.assignment?.title || selectedQueueSubmission.exam?.title}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11.5px] text-[var(--color-text-muted)] mb-0">Total score</p>
                  <p className="text-[24px] font-bold text-[var(--color-text)] leading-none mt-0.5 tabular-nums">
                    {queueGradingFailed || queueEvaluationPending
                      ? "—"
                      : queueFinalScore}
                    <span className="text-[14px] font-normal text-[var(--color-text-muted)]"> / {selectedQueueSubmission.assignment?.total_marks ?? selectedQueueSubmission.exam?.total_marks}</span>
                  </p>
                </div>
              </div>

              <div className="p-5 sm:p-6 space-y-5">
                {selectedQueueSubmission.warning_count > 0 && (
                  <div className="flex items-start gap-2.5 p-3.5 rounded-[var(--radius-md)] bg-[var(--color-warning-soft)] border border-[var(--color-warning-border)] text-[var(--color-warning)] text-[13px]">
                    <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                    <p className="m-0">{selectedQueueSubmission.warning_count} integrity warning{selectedQueueSubmission.warning_count > 1 ? "s" : ""}</p>
                  </div>
                )}

                {queueActionError && (
                  <ErrorNotice message={queueActionError} compact />
                )}
                {queueGradingFailed && (
                    <>
                      <div className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] p-3.5 text-[13px] text-[var(--color-danger)] sm:flex-row sm:items-center sm:justify-between">
                        <span>
                          Automatic grading failed. No rubric marks or feedback were generated.
                        </span>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          loading={queueRegradeMutation.isPending}
                          onClick={() => queueRegradeMutation.mutate(selectedQueueSubmission.id)}
                          className="shrink-0"
                        >
                          <RefreshCw size={14} />
                          Retry grading
                        </Button>
                      </div>
                      {queueEvaluation?.review_reason && (
                        <p className="m-0 -mt-3 text-[12px] text-[var(--color-text-muted)]">
                          Failure detail: {queueEvaluation.review_reason}
                        </p>
                      )}
                {queueEvaluationPending && (
                      <p className="m-0 rounded-[var(--radius-md)] border border-[var(--color-info-border)] bg-[var(--color-info-soft)] p-3 text-[13px] text-[var(--color-info)]">
                        Automatic grading is still running. Rubric scores and feedback will appear when it finishes.
                      </p>
                )}
                    </>
                  )}

                <div>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <p className="m-0 text-[12px] font-semibold text-[var(--color-text-muted)]">Student response</p>
                    {selectedQueueSubmission.assessment_type === "assignment" &&
                      selectedQueueSubmission.document?.filename && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          loading={queueDownloading}
                          onClick={handleQueueDocumentDownload}
                        >
                          <Download size={14} />
                          {queueDownloading ? "Downloading..." : "Download original"}
                        </Button>
                      )}
                  </div>
                  {selectedQueueSubmission.assessment_type === "assignment" && queueExtractedText ? (
                    <div className="max-h-72 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-3">
                      <div className="mb-2 text-[10px] text-[var(--color-text-muted)]">
                        {queueMistakeLines.size || queueImprovementLines.size ? (
                          <span className="flex flex-wrap gap-x-3 gap-y-1">
                            <span className="text-[var(--color-danger)]">Red: cited mistake</span>
                            <span className="text-[var(--color-warning)]">Amber: cited correction</span>
                          </span>
                        ) : (
                          "The rubric feedback does not cite a specific line number."
                        )}
                      </div>
                      <div className="font-mono text-xs leading-relaxed">
                        {queueExtractedText.split(/\r?\n/).map((line, index) => {
                          const lineNumber = index + 1;
                          const isMistake = queueMistakeLines.has(lineNumber);
                          const isImprovement = queueImprovementLines.has(lineNumber);
                          return (
                            <div
                              key={`${lineNumber}-${line}`}
                              className={`flex min-h-[22px] gap-2 rounded-[var(--radius-xs)] px-2 py-0.5 ${
                                isMistake
                                  ? "bg-[var(--color-danger-soft)] ring-1 ring-[var(--color-danger-border)]"
                                  : isImprovement
                                    ? "bg-[var(--color-warning-soft)] ring-1 ring-[var(--color-warning-border)]"
                                    : ""
                              }`}
                            >
                              <span className="w-8 shrink-0 select-none text-right text-[var(--color-text-muted)]">{lineNumber}</span>
                              <span className="min-w-0 whitespace-pre-wrap break-words text-[var(--color-text)]">{line || " "}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)]">
                      <p className="text-[14px] text-[var(--color-text)] leading-relaxed mb-0 whitespace-pre-wrap">
                        {queueAnswerText || (selectedQueueSubmission.document?.filename
                          ? `Uploaded document: ${selectedQueueSubmission.document.filename}${queueAssignmentSubmission ? " (text extraction is unavailable)" : ""}`
                          : "No text response was submitted.")}
                      </p>
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-[14px] font-semibold text-[var(--color-text)] mb-3">Criterion scoring</h3>
                  {queueCriteria.length > 0 ? (
                    <div className="divide-y divide-[var(--color-border)] border border-[var(--color-border)] rounded-[var(--radius-md)] overflow-hidden">
                      {queueCriteria.map((criterion, index) => {
                        const maxPoints = Number(criterion.max_points || criterion.maxPoints || 0);
                        const awarded = criterion.awardedPoints == null
                          ? ""
                          : Number(criterion.awardedPoints);
                        const pct = maxPoints > 0 ? Math.round((awarded / maxPoints) * 100) : 0;
                        const feedbackSection = queueFeedbackSections[index];
                        return (
                          <div key={criterion.criterion_id || criterion.id} className="p-4 bg-[var(--color-card)]">
                            <div className="flex items-start justify-between gap-4">
                              <div className="min-w-0">
                                <p className="text-[13.5px] font-semibold text-[var(--color-text)] m-0">
                                  {criterion.criterion_name || criterion.title || "Criterion"}
                                </p>
                                {selectedQueueSubmission.assessment_type === "assignment" ? (
                                  <>
                                    {feedbackSection?.strength && (
                                      <p className="text-[12.5px] text-[var(--color-text-muted)] mt-1 mb-0">
                                        <strong>What went well: </strong>
                                        {feedbackSection.strength}
                                      </p>
                                    )}
                                    {feedbackSection?.mistake && (
                                      <div className="mt-2 rounded-[var(--radius-sm)] border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] p-2.5 text-[12.5px] leading-relaxed">
                                        <strong className="text-[var(--color-danger)]">Why marks were deducted: </strong>
                                        <span className="text-[var(--color-text-secondary)]">{feedbackSection.mistake}</span>
                                      </div>
                                    )}
                                    {feedbackSection?.improvement && (
                                      <div className="mt-2 rounded-[var(--radius-sm)] border border-[var(--color-warning-border)] bg-[var(--color-warning-soft)] p-2.5 text-[12.5px] leading-relaxed">
                                        <strong className="text-[var(--color-warning)]">How to improve: </strong>
                                        <span className="text-[var(--color-text-secondary)]">{feedbackSection.improvement}</span>
                                      </div>
                                    )}
                                    {feedbackSection?.remaining && (
                                      <p className="text-[12.5px] text-[var(--color-text-muted)] mt-1 mb-0 whitespace-pre-wrap">
                                        {feedbackSection.remaining}
                                      </p>
                                    )}
                                  </>
                                ) : (
                                  <p className="text-[12.5px] text-[var(--color-text-muted)] mt-0.5 mb-0">
                                    {criterion.feedback || criterion.comment || ""}
                                  </p>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <input
                                  type="number"
                                  step="0.5"
                                  min={0}
                                  max={maxPoints}
                                  value={awarded}
                                  disabled={queueGradingFailed || queueEvaluationPending}
                                  onChange={(event) => {
                                    const value = Math.min(maxPoints, Math.max(0, Number(event.target.value) || 0));
                                    setQueueCriteria((prev) => prev.map((item) =>
                                      (item.criterion_id || item.id) === (criterion.criterion_id || criterion.id)
                                        ? { ...item, awardedPoints: value }
                                        : item
                                    ));
                                  }}
                                  className="w-16 h-8 px-2 text-right tabular-nums text-[13px] rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]"
                                />
                                <span className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                                  {queueGradingFailed ? `Not graded / ${maxPoints}` : `/ ${maxPoints}`}
                                </span>
                              </div>
                            </div>
                            <div className="mt-2.5 h-1.5 rounded-full bg-[var(--color-surface-subtle)] overflow-hidden">
                              <div className="h-full rounded-full bg-[var(--color-primary)] transition-all" style={{ width: `${Math.max(0, pct)}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="py-8 px-4 text-center rounded-[var(--radius-md)] border border-dashed border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-[13px] text-[var(--color-text-muted)]">
                      Criterion details are not available yet.
                    </div>
                  )}
                </div>

                {queueCanFinalize && (
                  <>
                    <div>
                      <label htmlFor="queue-feedback" className="block text-[12.5px] font-semibold text-[var(--color-text-secondary)] mb-1.5">Feedback note for student</label>
                      <textarea
                        id="queue-feedback"
                        rows={3}
                        value={queueNote}
                        onChange={(event) => setQueueNote(event.target.value)}
                        className="w-full p-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-card)] text-[13.5px] text-[var(--color-text)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-border)] focus:border-[var(--color-primary)] resize-none"
                      />
                    </div>

                    <div className="pt-4 border-t border-[var(--color-border)] flex items-center justify-between gap-4">
                      <span className="text-[12.5px] text-[var(--color-text-muted)]">Changes apply immediately upon approval.</span>
                      <Button
                        size="sm"
                        loading={queueApproveMutation.isPending}
                        onClick={() => queueApproveMutation.mutate({
                          submissionId: selectedQueueSubmission.id,
                          score: queueFinalScore,
                          reason:
                            queueNote && queueNote !== queueEvaluation?.review_reason
                              ? queueNote
                              : "Evaluation approved",
                          unchanged:
                            !queueEdited &&
                            queueNote === (queueEvaluation?.feedback_note || queueEvaluation?.override_reason || queueEvaluation?.review_reason || ""),
                          criterionScores: queueEdited
                            ? queueCriteria.map((criterion) => ({
                                criterion_id: criterion.criterion_id,
                                score: Number(criterion.awardedPoints || 0),
                              }))
                            : [],
                          assessmentType: selectedQueueSubmission.assessment_type,
                        })}
                      >
                        <CheckCircle2 size={15} />
                        Approve & finalize
                      </Button>
                    </div>
                  </>
                )}
              </div>
            </section>
          ) : (
            <section className="lg:col-span-8 min-h-72 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-card)] flex items-center justify-center text-[13px] text-[var(--color-text-muted)]">
              Select a submission to review.
            </section>
          )}
        </div>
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
          <p className="hidden sm:block text-sm text-[var(--color-text-muted)] mt-1 mb-0">
            Monitor grades, class averages, and pass rate analytics across all
            sections and assessments.
          </p>
        </div>

        {overviewLoading ? (
          <LoadingState label="Loading performance analytics..." />
        ) : overviewError ? (
          <ErrorNotice message="We couldn't load class performance. Please try again." />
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
            preset="classPerformance"
            onAction={() => navigate("/exams")}
          />
        )}
      </div>
    );
  }

  return (
    <EmptyState preset="resultsDenied" />
  );
};

export default Results;
