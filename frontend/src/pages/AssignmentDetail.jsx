import { isAwaitingMarks, isProvisional } from "../lib/results";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  FileText,
  Lightbulb,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import api from "../api/api";
import { useApp } from "../hooks/useApp";
import DocumentUpload, { formatSize } from "../components/DocumentUpload";
import ErrorNotice from "../components/ErrorNotice";
import friendlyError from "../lib/errors";
import {
  Badge,
  Button,
  Card,
  FormField,
  Input,
  LoadingState,
  EmptyState,
  FilterTabs,
  Modal,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui";

const STATE_LABEL = {
  not_started: "Not started",
  draft: "Not turned in",
  closed: "Closed",
  submitted: "Grading...",
  evaluated: "Marked",
  grading_failed: "Grading failed",
};

const ASSIGNMENT_STATUS = {
  draft: { label: "Draft", tone: "neutral" },
  active: { label: "Open", tone: "success" },
  closed: { label: "Closed", tone: "danger" },
};

const STATE_TONE = {
  not_started: "neutral",
  draft: "warning",
  closed: "danger",
  submitted: "info",
  evaluated: "success",
  grading_failed: "danger",
};

const formatDate = (value) =>
  value
    ? new Date(value).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";

const EMPTY_DOCUMENTS = [];

const splitGradingFeedback = (feedback = "") => {
  const text = String(feedback || "").trim();
  const strengthLabel = /What went well\s*:/i;
  const deductionLabel = /Why marks were deducted\s*:/i;
  const improvementLabel = /How to improve\s*:/i;
  const strengthMatch = text.match(strengthLabel);
  const deductionMatch = text.match(deductionLabel);
  const improvementMatch = text.match(improvementLabel);

  if (strengthMatch || deductionMatch || improvementMatch) {
    const section = (match, nextLabels) => {
      if (!match) return "";
      const start = text.indexOf(match[0]) + match[0].length;
      const rest = text.slice(start);
      const nextIndexes = nextLabels
        .map((label) => rest.match(label)?.index)
        .filter((index) => index != null);
      return rest.slice(0, nextIndexes.length ? Math.min(...nextIndexes) : undefined).trim();
    };
    return {
      strength: section(strengthMatch, [deductionLabel, improvementLabel]),
      deduction: section(deductionMatch, [strengthLabel, improvementLabel]),
      improvement: section(improvementMatch, [strengthLabel, deductionLabel]),
      other: "",
    };
  }

  const separator = text.match(/[;.!?]\s+(?=(?:add|include|define|explain|provide|describe|compare|contrast|specify|outline|mention|state|support|clarify)\b)/i);
  if (separator && /(?:missing|missed|incorrect|wrong|lacks|does not|did not|omits|unclear)/i.test(text.slice(0, separator.index))) {
    const splitAt = separator.index + separator[0].length;
    return {
      strength: "",
      deduction: text.slice(0, splitAt).replace(/[;.!?]\s*$/, "").trim(),
      improvement: text.slice(splitAt).trim(),
      other: "",
    };
  }

  return { strength: "", deduction: "", improvement: "", other: text };
};

const feedbackReferencesLine = (feedback, lineNumber) => {
  const matches = feedback.matchAll(/\bLines?\s+(\d+)(?:\s*[-–]\s*(\d+))?/gi);
  for (const match of matches) {
    const first = Number(match[1]);
    const last = Number(match[2] || first);
    if (lineNumber >= first && lineNumber <= last) return true;
  }
  return false;
};

const toDateTimeInput = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};

const downloadFile = async (url, fallbackName, onError) => {
  try {
    const res = await api.get(url, { responseType: "blob" });
    const disposition = res.headers?.["content-disposition"] || "";
    const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
    const name = match ? decodeURIComponent(match[1]) : fallbackName;
    const objectUrl = URL.createObjectURL(res.data);
    const link = window.document.createElement("a");
    link.href = objectUrl;
    link.download = name;
    link.click();
    URL.revokeObjectURL(objectUrl);
  } catch (err) {
    onError(friendlyError(err, "We couldn't download the file. Please try again."));
  }
};

const BackLink = () => (
  <Link to="/assignments" className="inline-flex mb-4">
    <Button variant="ghost" size="sm">
      <ArrowLeft size={15} />
      All assignments
    </Button>
  </Link>
);

const BriefCard = ({ assignment, onError }) => {
  if (!assignment.brief) return null;
  return (
    <Card className="space-y-3">
      <h2
        className="text-base font-bold text-[var(--color-text)] m-0"
        style={{ fontFamily: "var(--font-display)" }}
      >
        Assignment file
      </h2>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[var(--color-surface-subtle)] border border-[var(--color-border)] rounded-[var(--radius-md)]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-[var(--radius-sm)] bg-[var(--color-primary-soft)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
            <FileText size={17} />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[var(--color-text)] truncate">
              {assignment.brief.filename}
            </div>
            <div className="text-xs text-[var(--color-text-muted)] tabular-nums">
              {formatSize(assignment.brief.size_bytes)}
            </div>
          </div>
        </div>
        <Button
          size="sm"
          onClick={() =>
            downloadFile(
              `/assignments/${assignment.id}/brief`,
              assignment.brief.filename,
              onError
            )
          }
        >
          <Download size={14} />
          Download
        </Button>
      </div>
    </Card>
  );
};

const TeacherView = ({ assignment, refetchAssignment }) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [overrideFor, setOverrideFor] = useState(null);
  const [overrideScore, setOverrideScore] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
  const [reviewFor, setReviewFor] = useState(null);
  const [filesFor, setFilesFor] = useState(null);
  const [submissionFiles, setSubmissionFiles] = useState([]);
  const [submissionQuery, setSubmissionQuery] = useState("");
  const [submissionFilter, setSubmissionFilter] = useState("All");
  const [criteria, setCriteria] = useState(assignment.criteria);
  const [dueAt, setDueAt] = useState(() => toDateTimeInput(assignment.due_at));
  const [cutoffAt, setCutoffAt] = useState(() =>
    toDateTimeInput(assignment.cutoff_at)
  );

  const roster = useQuery({
    queryKey: ["assignment-roster", assignment.id],
    queryFn: async () =>
      (await api.get(`/assignments/${assignment.id}/submissions`)).data,
  });

  const reviewSubmission = useQuery({
    queryKey: ["assignment-review-submission", reviewFor],
    enabled: Boolean(reviewFor),
    queryFn: async () =>
      (await api.get(`/assignments/submissions/${reviewFor}`)).data,
  });

  const reviewEvaluation = useQuery({
    queryKey: ["assignment-review-evaluation", reviewFor],
    enabled: Boolean(reviewFor),
    queryFn: async () =>
      (await api.get(`/assignments/submissions/${reviewFor}/evaluation`)).data,
  });

  const openSubmissionFiles = async (submissionId) => {
    try {
      const response = await api.get(`/assignments/submissions/${submissionId}`);
      setSubmissionFiles(
        response.data.documents ||
          (response.data.document ? [response.data.document] : [])
      );
      setFilesFor(submissionId);
    } catch (err) {
      setError(friendlyError(err, "The submitted files could not be loaded."));
    }
  };

  const anyGraded = (roster.data || []).some((r) => r.state === "evaluated");
  const criteriaTotal = criteria.reduce(
    (sum, c) => sum + Number(c.marks || 0),
    0
  );

  const publishMutation = useMutation({
    mutationFn: async () =>
      (await api.post(`/assignments/${assignment.id}/publish`)).data,
    onSuccess: (data) => {
      setError("");
      setNotice(
        data.warnings?.length
          ? data.warnings.join(" ")
          : "Published. Students in this class can now see it."
      );
      refetchAssignment();
    },
    onError: (err) =>
      setError(friendlyError(err, "We couldn't publish the assignment. Please try again.")),
  });

  const closeMutation = useMutation({
    mutationFn: async () =>
      (await api.post(`/assignments/${assignment.id}/close`)).data,
    onSuccess: () => {
      setNotice("Closed. No further work will be accepted.");
      setError("");
      refetchAssignment();
      queryClient.invalidateQueries({
        queryKey: ["assignment-roster", assignment.id],
      });
    },
    onError: (err) =>
      setError(friendlyError(err, "We couldn't close the assignment. Please try again.")),
  });

  const scheduleMutation = useMutation({
    mutationFn: async () => {
      return (
        await api.put(`/assignments/${assignment.id}`, {
          title: assignment.title,
          instructions: assignment.instructions,
          model_answer: assignment.model_answer,
          total_marks: assignment.total_marks,
          section_id: assignment.section_id,
          due_at: new Date(dueAt).toISOString(),
          cutoff_at: cutoffAt ? new Date(cutoffAt).toISOString() : null,
        })
      ).data;
    },
    onSuccess: (updated) => {
      setDueAt(toDateTimeInput(updated.due_at));
      setCutoffAt(toDateTimeInput(updated.cutoff_at));
      setNotice(
        updated.status === "active"
        ? "Deadline updated. Assignment is open and previous submissions were cleared."
          : "Deadline updated."
      );
      setError("");
      refetchAssignment();
      queryClient.invalidateQueries({ queryKey: ["assignments"] });
      queryClient.invalidateQueries({ queryKey: ["assignment-roster", assignment.id] });
      queryClient.invalidateQueries({ queryKey: ["student-assignments"] });
      queryClient.invalidateQueries({ queryKey: ["student-assignments"] });
    },
    onError: (err) =>
      setError(friendlyError(err, "We couldn't update the deadline. Please try again.")),
  });

  const rubricMutation = useMutation({
    mutationFn: async () =>
      (
        await api.put(`/assignments/${assignment.id}/criteria`, {
          criteria,
        })
      ).data,
    onSuccess: (data) => {
      setCriteria(data.criteria);
      setNotice("Rubric saved.");
      setError("");
      refetchAssignment();
    },
    onError: (err) =>
      setError(friendlyError(err, "We couldn't save the rubric. Please try again.")),
  });

  const generateMutation = useMutation({
    mutationFn: async () =>
      (await api.post(`/assignments/${assignment.id}/generate-rubric`)).data,
    onSuccess: (data) => {
      setCriteria(data.criteria);
      setNotice("Rubric drafted. Review the marks before publishing.");
      setError("");
      refetchAssignment();
    },
    onError: (err) =>
      setError(friendlyError(err, "We couldn't create the rubric. Please try again.")),
  });

  const regradeAllMutation = useMutation({
    mutationFn: async () =>
      (await api.post(`/assignments/${assignment.id}/regrade-all`)).data,
    onSuccess: (data) => {
      setNotice(
        `Re-grading ${data.scheduled} submission${data.scheduled === 1 ? "" : "s"}.`
      );
      setError("");
      queryClient.invalidateQueries({
        queryKey: ["assignment-roster", assignment.id],
      });
    },
    onError: (err) =>
      setError(friendlyError(err, "We couldn't start re-grading. Please try again.")),
  });

  const regradeOneMutation = useMutation({
    mutationFn: async (sid) =>
      (await api.post(`/assignments/submissions/${sid}/regrade`)).data,
    onSuccess: () => {
      setNotice("Re-grading that submission.");
      setError("");
      queryClient.invalidateQueries({
        queryKey: ["assignment-roster", assignment.id],
      });
    },
    onError: (err) =>
      setError(friendlyError(err, "We couldn't re-grade this submission. Please try again.")),
  });

  const approveMutation = useMutation({
    mutationFn: async (submissionId) =>
      (await api.post(`/assignments/submissions/${submissionId}/approve`)).data,
    onSuccess: () => {
      setReviewFor(null);
      setNotice("Evaluation approved. The mark is now visible to the student.");
      setError("");
      queryClient.invalidateQueries({ queryKey: ["assignment-roster", assignment.id] });
      queryClient.invalidateQueries({ queryKey: ["student-assignments"] });
    },
    onError: (err) =>
      setError(friendlyError(err, "The evaluation could not be approved.")),
  });

  const overrideMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post(`/assignments/submissions/${overrideFor}/override`, {
          total_score: Number(overrideScore),
          override_reason: overrideReason,
        })
      ).data,
    onSuccess: () => {
      setOverrideFor(null);
      setOverrideScore("");
      setOverrideReason("");
      setNotice("Score updated.");
      setError("");
      queryClient.invalidateQueries({
        queryKey: ["assignment-roster", assignment.id],
      });
    },
    onError: (err) =>
      setError(friendlyError(err, "We couldn't change the score. Please try again.")),
  });

  const addCriterion = () =>
    setCriteria([
      ...criteria,
      {
        criterion_name: "",
        description: "",
        keywords: "",
        marks: 1,
        weight: 1,
      },
    ]);

  const updateCriterion = (index, field, value) => {
    setCriteria((prev) =>
      prev.map((c, i) => (i === index ? { ...c, [field]: value } : c))
    );
  };

  return (
    <div className="space-y-5">
      <BackLink />

      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1
                className="text-xl sm:text-2xl font-bold text-[var(--color-text)] m-0"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {assignment.title}
              </h1>
              <Badge tone={ASSIGNMENT_STATUS[assignment.status]?.tone || "neutral"}>
                {ASSIGNMENT_STATUS[assignment.status]?.label || "Draft"}
              </Badge>
            </div>
            <div className="text-xs sm:text-sm text-[var(--color-text-muted)] mt-1.5 tabular-nums">
              {assignment.total_marks} marks · due{" "}
              {formatDate(assignment.due_at)}
              {assignment.cutoff_at &&
                ` · closes ${formatDate(assignment.cutoff_at)}`}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {assignment.status === "draft" && (
              <Button
                size="sm"
                loading={publishMutation.isPending}
                onClick={() => publishMutation.mutate()}
              >
                <Send size={14} />
                {publishMutation.isPending ? "Publishing..." : "Publish"}
              </Button>
            )}
            {assignment.status === "active" && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => closeMutation.mutate()}
              >
                Close
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              loading={regradeAllMutation.isPending}
              onClick={() => regradeAllMutation.mutate()}
            >
              <RefreshCw size={14} />
              Re-grade all
            </Button>
          </div>
        </div>
        <p className="text-sm text-[var(--color-text-secondary)] whitespace-pre-wrap leading-relaxed m-0">
          {assignment.instructions}
        </p>
      </Card>

      <Card className="space-y-3">
        <h2
          className="text-base font-bold text-[var(--color-text)] m-0"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Submission schedule
        </h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (cutoffAt && new Date(cutoffAt) < new Date(dueAt)) {
              setError("The final cutoff must be after the due date.");
              return;
            }
            setError("");
            scheduleMutation.mutate();
          }}
          className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end"
        >
          <FormField label="Due date">
            <Input
              type="datetime-local"
              required
              value={dueAt}
              onChange={(event) => setDueAt(event.target.value)}
            />
          </FormField>
          <FormField label="Final cutoff (optional)">
            <Input
              type="datetime-local"
              value={cutoffAt}
              onChange={(event) => setCutoffAt(event.target.value)}
            />
          </FormField>
          <Button type="submit" loading={scheduleMutation.isPending}>
            {scheduleMutation.isPending ? "Saving..." : "Save deadline"}
          </Button>
        </form>
        <p className="text-xs text-[var(--color-text-muted)] m-0">
          The assignment closes at the final cutoff, or at the due date when no
          cutoff is set. Extending the date reopens it.
        </p>
      </Card>

      {notice && (
        <ErrorNotice
          message={notice}
          tone="warning"
          compact
          onDismiss={() => setNotice("")}
        />
      )}
      {error && (
        <ErrorNotice message={error} compact onDismiss={() => setError("")} />
      )}

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              className="text-base font-bold text-[var(--color-text)] m-0"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Assignment file
            </h2>
            <p className="text-xs text-[var(--color-text-muted)] mt-1 mb-0">
              Optional worksheet or brief that students can download.
            </p>
          </div>
          {assignment.brief && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                downloadFile(
                  `/assignments/${assignment.id}/brief`,
                  assignment.brief.filename,
                  setError
                )
              }
            >
              <Download size={14} />
              Download current file
            </Button>
          )}
        </div>
        <DocumentUpload
          endpoint={`/assignments/${assignment.id}/brief`}
          document={
            assignment.brief
              ? { ...assignment.brief, extraction_status: null, word_count: 0 }
              : null
          }
          title="Upload the file students will download"
          hint="PDF, Word (DOCX), PowerPoint (PPTX), notebook, text or source code, up to 10 MB. You can replace it at any time."
          onResult={() => {
            setNotice("Assignment file uploaded. Students can download it.");
            setError("");
            refetchAssignment();
          }}
          onRemoved={() => {
            setNotice("Assignment file removed.");
            setError("");
            refetchAssignment();
          }}
        />
      </Card>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            className="text-base font-bold text-[var(--color-text)] m-0"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Rubric
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              loading={generateMutation.isPending}
              disabled={generateMutation.isPending || anyGraded}
              onClick={() => generateMutation.mutate()}
            >
              <Sparkles size={14} />
              {generateMutation.isPending ? "Drafting..." : "Generate with AI"}
            </Button>
            <Button
              size="sm"
              loading={rubricMutation.isPending}
              disabled={rubricMutation.isPending || anyGraded}
              onClick={() => rubricMutation.mutate()}
            >
              {rubricMutation.isPending ? "Saving..." : "Save rubric"}
            </Button>
          </div>
        </div>

        {anyGraded && (
          <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-[var(--radius-sm)] bg-[var(--color-warning-soft)] border border-[var(--color-warning-border)] text-[var(--color-warning)] text-xs leading-relaxed">
            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
            <span>
              The marked rubric is locked to keep all student results
              consistent. Use Change mark for an individual submission.
            </span>
          </div>
        )}

        {criteria.length === 0 && (
          <EmptyState
            preset="rubric"
            bare
            onAction={anyGraded ? undefined : addCriterion}
          />
        )}

        <div className="space-y-2.5">
          {criteria.map((c, i) => (
            <div key={c.id || i} className="plixor-criteria-row">
              <Input
                value={c.criterion_name}
                placeholder="Criterion"
                disabled={anyGraded}
                onChange={(e) =>
                  updateCriterion(i, "criterion_name", e.target.value)
                }
              />
              <Input
                value={c.description}
                placeholder="What you are looking for"
                disabled={anyGraded}
                onChange={(e) =>
                  updateCriterion(i, "description", e.target.value)
                }
              />
              <Input
                value={c.keywords}
                placeholder="keywords, comma separated"
                disabled={anyGraded}
                onChange={(e) => updateCriterion(i, "keywords", e.target.value)}
              />
              <Input
                type="number"
                min="0.5"
                step="0.5"
                value={c.marks}
                disabled={anyGraded}
                onChange={(e) => updateCriterion(i, "marks", e.target.value)}
              />
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {!anyGraded && criteria.length > 0 ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={addCriterion}
            >
              <Plus size={14} />
              Add criterion
            </Button>
          ) : (
            <span />
          )}

          <div
            className={`text-xs font-semibold tabular-nums ${
              Math.abs(criteriaTotal - assignment.total_marks) > 0.01
                ? "text-[var(--color-warning)]"
                : "text-[var(--color-text-muted)]"
            }`}
          >
            Criteria total {criteriaTotal || 0} of {assignment.total_marks} marks
            {Math.abs(criteriaTotal - assignment.total_marks) > 0.01 &&
              " — scaled automatically to the assignment total."}
          </div>
        </div>
      </Card>

      <Card className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <h2
            className="text-base font-bold text-[var(--color-text)] m-0"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Submissions
          </h2>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-[210px]">
              <Search size={14} className="text-[var(--color-text-muted)] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={submissionQuery}
                onChange={(event) => setSubmissionQuery(event.target.value)}
                placeholder="Search student or roll..."
                className="w-full h-8 pl-8 pr-7 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-[12.5px] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:bg-[var(--color-card)] focus:border-[var(--color-primary)]"
              />
              {submissionQuery && (
                <button
                  type="button"
                  onClick={() => setSubmissionQuery("")}
                  aria-label="Clear student search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <FilterTabs
              label="Filter assignment submissions"
              value={submissionFilter}
              onChange={setSubmissionFilter}
              items={["All", "Marked", "Grading", "Not started"]}
            />
          </div>
        </div>

        {roster.isLoading && <LoadingState label="Loading submissions..." />}
        {roster.isError && (
          <ErrorNotice
            message={friendlyError(
              roster.error,
              "We couldn't load the class list. Please try again."
            )}
            onRetry={() => roster.refetch()}
          />
        )}

        {roster.data?.length === 0 && (
          <EmptyState
            preset="roster"
            bare
            onAction={() => navigate("/sections")}
          />
        )}

        {roster.data?.length > 0 && (
          <Table>
            <TableHead>
              <TableRow>
                <TableHeader>Roll</TableHeader>
                <TableHeader>Student</TableHeader>
                <TableHeader>State</TableHeader>
                <TableHeader>Words</TableHeader>
                <TableHeader>Mark</TableHeader>
                <TableHeader align="right">Actions</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {roster.data
                .filter((row) => {
                  const query = submissionQuery.trim().toLowerCase();
                  const matchesQuery =
                    !query ||
                    row.full_name?.toLowerCase().includes(query) ||
                    String(row.roll_number || "").toLowerCase().includes(query);
                  const matchesFilter =
                    submissionFilter === "All" ||
                    (submissionFilter === "Marked" && row.state === "evaluated") ||
                    (submissionFilter === "Grading" && row.state === "submitted") ||
                    (submissionFilter === "Not started" && row.state === "not_started");
                  return matchesQuery && matchesFilter;
                })
                .map((row) => (
                <TableRow key={row.student_id}>
                  <TableCell numeric className="text-[var(--color-text-muted)]">
                    {row.roll_number}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold">{row.full_name}</span>
                      {row.is_late && <Badge tone="warning">Late</Badge>}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Badge tone={STATE_TONE[row.state] || "neutral"}>
                        {STATE_LABEL[row.state] || row.state}
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell numeric className="text-[var(--color-text-secondary)]">
                    {row.word_count ?? "—"}
                  </TableCell>
                  <TableCell numeric className="font-bold">
                    {row.total_score != null
                      ? `${row.total_score} / ${assignment.total_marks}`
                      : "—"}
                    {row.raw_score != null &&
                      row.raw_score !== row.total_score && (
                        <span className="text-[var(--color-text-muted)] font-normal text-xs ml-1.5">
                          (rubric {row.raw_score})
                        </span>
                      )}
                  </TableCell>
                  <TableCell align="right">
                    {row.submission_id && (
                      <div className="inline-flex items-center gap-1.5">
                        {row.document_count > 0 && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              openSubmissionFiles(row.submission_id)
                            }
                          >
                            <Download size={13} />
                            Files ({row.document_count})
                          </Button>
                        )}
                        {row.needs_review && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => navigate("/submissions")}
                          >
                            Open Evaluation Queue
                          </Button>
                        )}
                        {row.state === "evaluated" && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setOverrideFor(row.submission_id);
                              setOverrideScore(String(row.total_score ?? ""));
                            }}
                          >
                            Change mark
                          </Button>
                        )}
                        {(row.state === "evaluated" ||
                          row.state === "grading_failed" ||
                          row.state === "submitted") && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              regradeOneMutation.mutate(row.submission_id)
                            }
                          >
                            Re-grade
                          </Button>
                        )}
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        {reviewFor && (
          <Card className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="m-0 text-base font-bold text-[var(--color-text)]">Evaluation review</h2>
                <p className="m-0 mt-1 text-xs text-[var(--color-text-muted)]">
                  Review the AI feedback before releasing marks to the student.
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setReviewFor(null)}>
                <X size={14} /> Close
              </Button>
            </div>

            {reviewSubmission.isLoading || reviewEvaluation.isLoading ? (
              <LoadingState label="Loading evaluation..." />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="border border-[var(--color-border)] rounded-[var(--radius-md)] overflow-hidden bg-[var(--color-card)]">
                  <div className="px-4 py-2.5 border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-xs font-bold">
                    Submitted file — line review
                  </div>
                  <div className="max-h-[520px] overflow-y-auto p-3">
                    {reviewSubmission.data?.document?.extracted_text ? (
                      <div className="font-mono text-xs leading-relaxed whitespace-pre-wrap">
                        {reviewSubmission.data.document.extracted_text.split("\n").map((line, index) => {
                          const citedBy = (reviewEvaluation.data?.criterion_scores || [])
                            .map((score) => splitGradingFeedback(score.feedback));
                          const citedForDeduction = citedBy.some((feedback) =>
                            feedbackReferencesLine(feedback.deduction, index + 1)
                          );
                          const citedForImprovement = citedBy.some((feedback) =>
                            feedbackReferencesLine(feedback.improvement, index + 1)
                          );
                          return (
                            <div
                              key={`${index}-${line}`}
                              className={`flex min-h-[22px] px-2 py-0.5 rounded-[var(--radius-xs)] ${
                                citedForDeduction
                                  ? "bg-[var(--color-danger-soft)] ring-1 ring-[var(--color-danger-border)]"
                                  : citedForImprovement
                                    ? "bg-[var(--color-warning-soft)] ring-1 ring-[var(--color-warning-border)]"
                                    : ""
                              }`}
                            >
                              <span className="w-10 shrink-0 text-[var(--color-text-muted)] select-none tabular-nums">{index + 1}</span>
                              <span>{line || " "}</span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="text-xs text-[var(--color-text-muted)] p-2">
                        Extracted text is not available. Download the original file for review.
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-3">
                  <h3 className="m-0 text-sm font-bold">Rubric &amp; feedback</h3>
                  {(reviewEvaluation.data?.criterion_scores || []).map((score) => {
                    const criterion = assignment.criteria?.find((item) => item.id === score.criterion_id);
                    const feedback = splitGradingFeedback(score.feedback);
                    const lostMarks = Number(criterion?.marks) > score.score;
                    return (
                      <div key={score.id} className="p-3 border border-[var(--color-border)] rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)]">
                        <div className="flex items-start justify-between gap-3">
                          <strong className="text-sm">{criterion?.criterion_name || "Rubric criterion"}</strong>
                          <Badge tone={lostMarks ? "danger" : "success"}>{score.score} / {criterion?.marks ?? "—"}</Badge>
                        </div>
                        {feedback.strength && <p className="mt-2 mb-0 text-xs"><strong>What went well: </strong>{feedback.strength}</p>}
                        {feedback.deduction && <p className="mt-2 mb-0 text-xs"><strong>Why marks were deducted: </strong>{feedback.deduction}</p>}
                        {feedback.improvement && <p className="mt-2 mb-0 text-xs"><strong>How to improve: </strong>{feedback.improvement}</p>}
                        {feedback.other && <p className="mt-2 mb-0 text-xs whitespace-pre-wrap">{feedback.other}</p>}
                      </div>
                    );
                  })}
                  <div className="mt-auto flex justify-end gap-2 pt-2">
                    <Button
                      loading={approveMutation.isPending}
                      onClick={() => approveMutation.mutate(reviewFor)}
                    >
                      Approve AI marks
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </Card>
        )}

        {overrideFor && (
          <div className="p-4 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)] space-y-3">
            <div className="text-sm font-bold text-[var(--color-text)]">
              Change this mark
            </div>
            <div className="flex flex-wrap items-end gap-2.5">
              <div className="w-28">
                <Input
                  type="number"
                  min="0"
                  max={assignment.total_marks}
                  step="0.5"
                  value={overrideScore}
                  onChange={(e) => setOverrideScore(e.target.value)}
                />
              </div>
              <div className="flex-1 min-w-[200px]">
                <Input
                  placeholder="Reason (recorded with the change)"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                />
              </div>
              <Button
                size="sm"
                loading={overrideMutation.isPending}
                disabled={overrideMutation.isPending || !overrideScore}
                onClick={() => overrideMutation.mutate()}
              >
                Save
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setOverrideFor(null)}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </Card>
      <Modal
        open={Boolean(filesFor)}
        onClose={() => setFilesFor(null)}
        title="Submitted files"
        subtitle={`${submissionFiles.length} file${submissionFiles.length === 1 ? "" : "s"}`}
        size="sm"
      >
        <div className="space-y-2">
          {submissionFiles.map((file) => (
            <div
              key={file.id}
              className="flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--color-border)] p-3"
            >
              <span className="min-w-0 truncate text-sm text-[var(--color-text)]">
                {file.filename}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  downloadFile(
                    `/assignments/submissions/${filesFor}/documents/${file.id}`,
                    file.filename,
                    setError
                  )
                }
              >
                <Download size={14} />
                Download
              </Button>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
};

const StudentView = ({ assignment }) => {
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const [confirmTurnIn, setConfirmTurnIn] = useState(false);

  const submission = useQuery({
    queryKey: ["my-assignment-submission", assignment.id],
    queryFn: async () => {
      try {
        return (await api.get(`/assignments/${assignment.id}/my-submission`))
          .data;
      } catch (err) {
        if (err.response?.status === 404) return null;
        throw err;
      }
    },
    refetchInterval: (query) =>
      isAwaitingMarks(query.state.data) ? 4000 : false,
  });

  const evaluation = useQuery({
    queryKey: ["my-assignment-evaluation", submission.data?.id],
    enabled: submission.data?.status === "evaluated" || isProvisional(submission.data),
    queryFn: async () =>
      (
        await api.get(
          `/assignments/submissions/${submission.data.id}/evaluation`
        )
      ).data,
  });

  const turnInMutation = useMutation({
    mutationFn: async () =>
      (await api.post(`/assignments/${assignment.id}/turn-in`)).data,
    onSuccess: () => {
      setError("");
      setConfirmTurnIn(false);
      queryClient.invalidateQueries({
        queryKey: ["my-assignment-submission", assignment.id],
      });
      queryClient.invalidateQueries({ queryKey: ["student-assignments"] });
      queryClient.invalidateQueries({ queryKey: ["my-submissions"] });
    },
    onError: (err) => {
      setConfirmTurnIn(false);
      setError(friendlyError(err, "We couldn't turn in your work. Please try again."));
    },
  });

  const current = submission.data;
  const isDraft = !current || current.status === "in_progress";
  const submissionDeadline = assignment.cutoff_at || assignment.due_at;
  const submissionWindowClosed =
    assignment.status !== "active" ||
    new Date(submissionDeadline).getTime() < Date.now();
  const documents =
    current?.documents ||
    (current?.document ? [current.document] : EMPTY_DOCUMENTS);
  const extractedDocumentsText = documents
    .filter((file) => file.extracted_text)
    .map((file) => `--- ${file.filename} ---\n${file.extracted_text}`)
    .join("\n\n");
  const gradeable = documents.some(
    (file) =>
      ["ok", "low_quality"].includes(file.extraction_status) ||
      (file.extraction_status === "no_text" &&
        file.content_type === "application/pdf")
  );

  return (
    <div className="space-y-5">
      <BackLink />

      <Card className="space-y-3">
        <h1
          className="text-xl sm:text-2xl font-bold text-[var(--color-text)] m-0"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {assignment.title}
        </h1>
        <div className="text-xs sm:text-sm text-[var(--color-text-muted)] tabular-nums">
          {assignment.total_marks} marks · due {formatDate(assignment.due_at)}
          {assignment.cutoff_at &&
            ` · closes ${formatDate(assignment.cutoff_at)}`}
        </div>
        <p className="text-sm text-[var(--color-text-secondary)] whitespace-pre-wrap leading-relaxed m-0">
          {assignment.instructions}
        </p>
      </Card>

      <BriefCard assignment={assignment} onError={setError} />

      {assignment.criteria?.length > 0 && (
        <Card className="space-y-3">
          <h2
            className="text-base font-bold text-[var(--color-text)] m-0"
            style={{ fontFamily: "var(--font-display)" }}
          >
            How this is marked
          </h2>
          <div className="grid gap-2.5">
            {assignment.criteria.map((c) => (
              <div
                key={c.id}
                className="flex items-start justify-between gap-4 px-4 py-3 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)]"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--color-text)]">
                    {c.criterion_name}
                  </div>
                  <div className="text-xs text-[var(--color-text-secondary)] mt-0.5 leading-relaxed">
                    {c.description}
                  </div>
                </div>
                <Badge tone="primary" className="tabular-nums shrink-0">
                  {c.marks} marks
                </Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      {error && (
        <ErrorNotice message={error} compact onDismiss={() => setError("")} />
      )}

      {(current?.status === "evaluated" || isProvisional(current)) && (
        <Card className="space-y-4">
          <div>
            <h2
              className="text-base font-bold text-[var(--color-text)] m-0"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Your mark
            </h2>
            <Badge tone={isProvisional(current) ? "warning" : "success"}>
              {isProvisional(current) ? "Provisional" : "Confirmed"}
            </Badge>
            {isProvisional(current) && (
              <p className="m-0 mt-1 text-xs text-[var(--color-text-muted)]">
                Awarded by AI and awaiting your teacher's approval. It may change.
              </p>
            )}
            <div
              className="text-3xl font-bold text-[var(--color-success)] tabular-nums mt-1"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {current.total_score}{" "}
              <span className="text-base font-medium text-[var(--color-text-muted)]">
                / {assignment.total_marks}
              </span>
            </div>
            {current.raw_score != null &&
              current.raw_score !== current.total_score && (
                <div className="text-xs text-[var(--color-text-muted)] mt-1 tabular-nums">
                  Rubric score {current.raw_score}, scaled to the assignment
                  total.
                </div>
              )}
          </div>

          {evaluation.data?.criterion_scores?.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="border border-[var(--color-border)] rounded-[var(--radius-md)] overflow-hidden bg-[var(--color-card)]">
                <div className="px-4 py-2.5 border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-xs font-bold text-[var(--color-text)]">
                  Submitted files
                </div>
                <div className="max-h-[520px] overflow-y-auto p-3">
                  {documents.length > 1 && (
                    <div className="mb-3 space-y-1">
                      {documents.map((file) => (
                        <div
                          key={file.id}
                          className="text-xs text-[var(--color-text-secondary)]"
                        >
                          {file.filename}
                        </div>
                      ))}
                    </div>
                  )}
                  {extractedDocumentsText ? (
                    <div className="font-mono text-xs leading-relaxed whitespace-pre-wrap text-[var(--color-text)]">
                      {extractedDocumentsText.split("\n").map((line, index) => {
                        const citedBy = evaluation.data.criterion_scores
                          .map((score) => ({
                            ...splitGradingFeedback(score.feedback),
                          }))
                          .filter((feedback) =>
                            Object.values(feedback).some((part) =>
                              feedbackReferencesLine(part, index + 1)
                            )
                          );
                        const citedForDeduction = citedBy.some((feedback) =>
                          feedbackReferencesLine(feedback.deduction, index + 1)
                        );
                        const citedForImprovement = citedBy.some((feedback) =>
                          feedbackReferencesLine(feedback.improvement, index + 1)
                        );
                        return (
                          <div
                            key={`${index}-${line}`}
                            className={`flex min-h-[22px] px-2 py-0.5 rounded-[var(--radius-xs)] ${
                              citedForDeduction
                                ? "bg-[var(--color-danger-soft)] ring-1 ring-[var(--color-danger-border)]"
                                : citedForImprovement || citedBy.length > 0
                                  ? "bg-[var(--color-warning-soft)] ring-1 ring-[var(--color-warning-border)]"
                                  : ""
                            }`}
                          >
                            <span className="w-10 shrink-0 text-[var(--color-text-muted)] select-none tabular-nums">
                              {index + 1}
                            </span>
                            <span>{line || " "}</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-xs text-[var(--color-text-muted)] p-2">
                      The submitted file text is not available for preview.
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-3">
                <h3 className="m-0 text-sm font-bold text-[var(--color-text)]">
                  Rubric &amp; feedback
                </h3>
                {evaluation.data.criterion_scores.map((score) => {
                  const criterion = assignment.criteria?.find(
                    (item) => item.id === score.criterion_id
                  );
                  const feedback = splitGradingFeedback(score.feedback);
                  const maximumMarks = Number(criterion?.marks);
                  const lostMarks =
                    Number.isFinite(maximumMarks) && maximumMarks > score.score;
                  return (
                    <div
                      key={score.id}
                      className="p-4 border border-[var(--color-border)] rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)]"
                    >
                      <div className="flex items-start justify-between gap-3 mb-1.5">
                        <strong className="text-sm text-[var(--color-text)]">
                          {criterion?.criterion_name || "Rubric criterion"}
                        </strong>
                        <Badge tone={lostMarks ? "danger" : "success"} className="tabular-nums shrink-0">
                          {score.score} / {criterion?.marks ?? "—"}
                        </Badge>
                      </div>
                      {feedback.deduction && (
                        <div className="mt-2 flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] p-2.5 text-xs leading-relaxed">
                          <AlertTriangle size={14} className="mt-0.5 shrink-0 text-[var(--color-danger)]" />
                          <span>
                            <strong className="text-[var(--color-danger)]">
                              {lostMarks ? "Why marks were deducted: " : "What needs attention: "}
                            </strong>
                            <span className="text-[var(--color-text-secondary)]">{feedback.deduction}</span>
                          </span>
                        </div>
                      )}
                      {feedback.improvement && (
                        <div className="mt-2 flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--color-warning-border)] bg-[var(--color-warning-soft)] p-2.5 text-xs leading-relaxed">
                          <Lightbulb size={14} className="mt-0.5 shrink-0 text-[var(--color-warning)]" />
                          <span>
                            <strong className="text-[var(--color-warning)]">How to improve: </strong>
                            <span className="text-[var(--color-text-secondary)]">{feedback.improvement}</span>
                          </span>
                        </div>
                      )}
                      {feedback.other && (
                        <p className="m-0 text-xs sm:text-sm text-[var(--color-text-secondary)] leading-relaxed whitespace-pre-wrap">
                          {feedback.other}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Card>
      )}

      {isAwaitingMarks(current) && (
        <ErrorNotice
          message="Submitted. AI is marking your work and your mark will appear here shortly."
          tone="info"
          compact
        />
      )}

      {current?.status === "grading_failed" && (
        <ErrorNotice
          message="Submitted. Your teacher will review your mark."
          compact
        />
      )}

      {current &&
        current.status !== "evaluated" &&
        !isProvisional(current) &&
        documents.length > 0 && (
          <Card className="space-y-2">
            <h2 className="m-0 text-sm font-bold text-[var(--color-text)]">
              Submitted files
            </h2>
            {documents.map((file) => (
              <p
                key={file.id}
                className="m-0 text-sm text-[var(--color-text-secondary)]"
              >
                {file.filename}
              </p>
            ))}
          </Card>
        )}

      {isDraft && submissionWindowClosed && (
        <ErrorNotice
          message="The deadline has passed. Late submissions are closed."
          compact
        />
      )}

      {isDraft && !submissionWindowClosed && (
        <Card>
          <DocumentUpload
            endpoint={`/assignments/${assignment.id}/document`}
            removeEndpoint={`/assignments/${assignment.id}/documents`}
            documents={documents}
            multiple
            hint="Upload multiple PDF, Word (DOCX), PowerPoint (PPTX), notebook, text or source code files. Each file can be up to 10 MB. You can remove them until you turn in."
            statusCopyOverrides={{
              no_text: {
                tone: "warn",
                text: "No text could be extracted. This PDF will be reviewed directly.",
              },
            }}
            onResult={() =>
              queryClient.invalidateQueries({
                queryKey: ["my-assignment-submission", assignment.id],
              })
            }
            onRemoved={() =>
              queryClient.invalidateQueries({
                queryKey: ["my-assignment-submission", assignment.id],
              })
            }
          />

          <Button
            className="mt-4"
            disabled={!gradeable || turnInMutation.isPending}
            onClick={() => setConfirmTurnIn(true)}
          >
            Turn in
          </Button>
        </Card>
      )}

      <Modal
        open={confirmTurnIn}
        onClose={() =>
          !turnInMutation.isPending && setConfirmTurnIn(false)
        }
        title="Turn in this assignment?"
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={turnInMutation.isPending}
              onClick={() => setConfirmTurnIn(false)}
            >
              Keep working
            </Button>
            <Button
              disabled={turnInMutation.isPending}
              onClick={() => turnInMutation.mutate()}
            >
              {turnInMutation.isPending ? "Turning in..." : "Turn in"}
            </Button>
          </>
        }
      >
        <p className="m-0 text-sm leading-relaxed text-[var(--color-text-secondary)]">
          You are submitting {documents.length} file
          {documents.length === 1 ? "" : "s"}. You will not be able to change
          your submission after turning it in.
        </p>
      </Modal>
    </div>
  );
};

const AssignmentDetail = () => {
  const { id } = useParams();
  const { isTeacher } = useApp();

  const assignment = useQuery({
    queryKey: ["assignment", id],
    queryFn: async () => (await api.get(`/assignments/${id}`)).data,
    refetchInterval: 15000,
  });

  if (assignment.isLoading) {
    return <LoadingState label="Loading assignment..." />;
  }

  if (assignment.isError) {
    return (
      <div className="space-y-4">
        <BackLink />
        <ErrorNotice
          message={friendlyError(
            assignment.error,
            "We couldn't load this assignment. Please try again."
          )}
          onRetry={() => assignment.refetch()}
        />
      </div>
    );
  }

  return isTeacher ? (
    <TeacherView
      assignment={assignment.data}
      refetchAssignment={assignment.refetch}
    />
  ) : (
    <StudentView assignment={assignment.data} />
  );
};

export default AssignmentDetail;
