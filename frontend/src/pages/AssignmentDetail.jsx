import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  FileText,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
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
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [overrideFor, setOverrideFor] = useState(null);
  const [overrideScore, setOverrideScore] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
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
          ? "Deadline updated. Assignment is open."
          : "Deadline updated."
      );
      setError("");
      refetchAssignment();
      queryClient.invalidateQueries({ queryKey: ["assignments"] });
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
            <h1
              className="text-xl sm:text-2xl font-extrabold text-[var(--color-text)] m-0"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {assignment.title}
            </h1>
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
          hint="PDF, Word, text or source code, up to 10 MB. You can replace it at any time."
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
        <h2
          className="text-base font-bold text-[var(--color-text)] m-0"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Submissions
        </h2>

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
              {roster.data.map((row) => (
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
                      {row.needs_review && (
                        <Badge tone="warning">Needs review</Badge>
                      )}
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
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={async () => {
                            try {
                              const res = await api.get(
                                `/assignments/submissions/${row.submission_id}/document`,
                                { responseType: "blob" }
                              );
                              const url = URL.createObjectURL(res.data);
                              const link = window.document.createElement("a");
                              link.href = url;
                              link.download = "submission";
                              link.click();
                              URL.revokeObjectURL(url);
                            } catch (err) {
                              setError(
                                friendlyError(
                                  err,
                                  "We couldn't download the document. Please try again."
                                )
                              );
                            }
                          }}
                        >
                          <Download size={13} />
                          File
                        </Button>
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
    </div>
  );
};

const StudentView = ({ assignment }) => {
  const queryClient = useQueryClient();
  const [error, setError] = useState("");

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
      query.state.data?.status === "submitted" ? 4000 : false,
  });

  const evaluation = useQuery({
    queryKey: ["my-assignment-evaluation", submission.data?.id],
    enabled: submission.data?.status === "evaluated",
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
      queryClient.invalidateQueries({
        queryKey: ["my-assignment-submission", assignment.id],
      });
      queryClient.invalidateQueries({ queryKey: ["student-assignments"] });
      queryClient.invalidateQueries({ queryKey: ["my-submissions"] });
    },
    onError: (err) =>
      setError(friendlyError(err, "We couldn't turn in your work. Please try again.")),
  });

  const current = submission.data;
  const isDraft = !current || current.status === "in_progress";
  const submissionDeadline = assignment.cutoff_at || assignment.due_at;
  const submissionWindowClosed =
    assignment.status !== "active" ||
    new Date(submissionDeadline).getTime() < Date.now();
  const document = current?.document || null;
  const gradeable =
    document && ["ok", "low_quality"].includes(document.extraction_status);

  return (
    <div className="space-y-5">
      <BackLink />

      <Card className="space-y-3">
        <h1
          className="text-xl sm:text-2xl font-extrabold text-[var(--color-text)] m-0"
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

      {current?.status === "evaluated" && (
        <Card className="space-y-4">
          <div>
            <h2
              className="text-base font-bold text-[var(--color-text)] m-0"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Your mark
            </h2>
            <div
              className="text-3xl font-extrabold text-[var(--color-success)] tabular-nums mt-1"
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
                  Submitted file
                </div>
                <div className="max-h-[520px] overflow-y-auto p-3">
                  {document?.extracted_text ? (
                    <div className="font-mono text-xs leading-relaxed whitespace-pre-wrap text-[var(--color-text)]">
                      {document.extracted_text.split("\n").map((line, index) => {
                        const highlighted =
                          evaluation.data.criterion_scores.some((score) =>
                            score.feedback?.includes(`Line ${index + 1}`)
                          );
                        return (
                          <div
                            key={`${index}-${line}`}
                            className={`flex min-h-[22px] px-2 py-0.5 rounded-[var(--radius-xs)] ${
                              highlighted
                                ? "bg-[var(--color-highlight-bg)] ring-1 ring-[var(--color-warning-border)]"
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
                {evaluation.data.criterion_scores.map((score) => {
                  const criterion = assignment.criteria?.find(
                    (item) => item.id === score.criterion_id
                  );
                  return (
                    <div
                      key={score.id}
                      className="p-4 border border-[var(--color-border)] rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)]"
                    >
                      <div className="flex items-start justify-between gap-3 mb-1.5">
                        <strong className="text-sm text-[var(--color-text)]">
                          {criterion?.criterion_name || "Rubric criterion"}
                        </strong>
                        <Badge tone="success" className="tabular-nums shrink-0">
                          {score.score} / {criterion?.marks ?? "—"}
                        </Badge>
                      </div>
                      {score.feedback && (
                        <p className="m-0 text-xs sm:text-sm text-[var(--color-text-secondary)] leading-relaxed whitespace-pre-wrap">
                          {score.feedback}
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

      {current?.status === "submitted" && (
        <ErrorNotice
          message="Submitted. Grading is in progress and will appear here shortly."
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
            document={document}
            hint="PDF, Word, text or source code, up to 10 MB. You can replace it until you turn it in."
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
            loading={turnInMutation.isPending}
            onClick={() => turnInMutation.mutate()}
          >
            <Send size={14} />
            {turnInMutation.isPending
              ? "Turning in..."
              : "Turn in — this is final"}
          </Button>
        </Card>
      )}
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
