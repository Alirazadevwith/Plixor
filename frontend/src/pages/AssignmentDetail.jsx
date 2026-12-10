import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  FileText,
  RefreshCw,
  Send,
  Sparkles,
} from "lucide-react";
import api from "../api/api";
import { useApp } from "../hooks/useApp";
import DocumentUpload, { formatSize } from "../components/DocumentUpload";
import ErrorNotice from "../components/ErrorNotice";
import friendlyError from "../lib/errors";

const CARD = {
  background: "#FFFFFF",
  border: "1px solid #E2E8F0",
  borderRadius: 10,
  padding: 20,
};

const INPUT = {
  width: "100%",
  padding: "8px 10px",
  border: "1px solid #CBD5E0",
  borderRadius: 6,
  fontSize: 13,
  fontFamily: "inherit",
  boxSizing: "border-box",
};

const BTN_PRIMARY = {
  padding: "9px 16px",
  borderRadius: 6,
  border: "none",
  background: "#4A90E2",
  color: "#FFFFFF",
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  gap: 7,
};

const BTN_SECONDARY = {
  ...BTN_PRIMARY,
  background: "#FFFFFF",
  color: "#4A5568",
  border: "1px solid #CBD5E0",
};

const STATE_LABEL = {
  not_started: "Not started",
  draft: "Not turned in",
  submitted: "Grading…",
  evaluated: "Marked",
  grading_failed: "Grading failed",
};

const formatDate = (value) =>
  value ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—";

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
    onError(friendlyError(err, "That file could not be downloaded."));
  }
};

const BriefCard = ({ assignment, onError }) => {
  if (!assignment.brief) return null;
  return (
    <div style={{ ...CARD, marginBottom: 16 }}>
      <h2 style={{ fontSize: 15, fontWeight: 600, color: "#1A202C", margin: "0 0 10px" }}>
        Assignment file
      </h2>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          padding: "11px 13px",
          background: "#F7FAFC",
          border: "1px solid #E2E8F0",
          borderRadius: 6,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          <FileText size={18} strokeWidth={2} style={{ color: "#4A90E2", flexShrink: 0 }} />
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: "#1A202C",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {assignment.brief.filename}
            </div>
            <div style={{ fontSize: 11.5, color: "#718096" }}>
              {formatSize(assignment.brief.size_bytes)}
            </div>
          </div>
        </div>
        <button
          type="button"
          style={BTN_PRIMARY}
          onClick={() =>
            downloadFile(
              `/assignments/${assignment.id}/brief`,
              assignment.brief.filename,
              onError
            )
          }
        >
          <Download size={14} strokeWidth={2} />
          Download
        </button>
      </div>
    </div>
  );
};

const BackLink = () => (
  <Link
    to="/assignments"
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: 6,
      fontSize: 13,
      color: "#4A90E2",
      textDecoration: "none",
      marginBottom: 16,
      fontWeight: 500,
    }}
  >
    <ArrowLeft size={15} strokeWidth={2} />
    All assignments
  </Link>
);

const TeacherView = ({ assignment, refetchAssignment }) => {
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [overrideFor, setOverrideFor] = useState(null);
  const [overrideScore, setOverrideScore] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
  const [criteria, setCriteria] = useState(assignment.criteria);

  const roster = useQuery({
    queryKey: ["assignment-roster", assignment.id],
    queryFn: async () => (await api.get(`/assignments/${assignment.id}/submissions`)).data,
  });

  const anyGraded = (roster.data || []).some((r) => r.state === "evaluated");
  const criteriaTotal = criteria.reduce((sum, c) => sum + Number(c.marks || 0), 0);

  const publishMutation = useMutation({
    mutationFn: async () => (await api.post(`/assignments/${assignment.id}/publish`)).data,
    onSuccess: (data) => {
      setError("");
      setNotice(
        data.warnings?.length
          ? data.warnings.join(" ")
          : "Published. Students in this class can now see it."
      );
      refetchAssignment();
    },
    onError: (err) => setError(friendlyError(err, "This assignment could not be published.")),
  });

  const closeMutation = useMutation({
    mutationFn: async () => (await api.post(`/assignments/${assignment.id}/close`)).data,
    onSuccess: () => {
      setNotice("Closed. No further work will be accepted.");
      setError("");
      refetchAssignment();
      queryClient.invalidateQueries({ queryKey: ["assignment-roster", assignment.id] });
    },
    onError: (err) => setError(friendlyError(err, "This assignment could not be closed.")),
  });

  const rubricMutation = useMutation({
    mutationFn: async () =>
      (await api.put(`/assignments/${assignment.id}/criteria`, { criteria })).data,
    onSuccess: (data) => {
      setCriteria(data.criteria);
      setNotice("Rubric saved.");
      setError("");
      refetchAssignment();
    },
    onError: (err) => setError(friendlyError(err, "The rubric could not be saved.")),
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
    onError: (err) => setError(friendlyError(err, "A rubric could not be generated.")),
  });

  const regradeAllMutation = useMutation({
    mutationFn: async () =>
      (await api.post(`/assignments/${assignment.id}/regrade-all`)).data,
    onSuccess: (data) => {
      setNotice(`Re-grading ${data.scheduled} submission${data.scheduled === 1 ? "" : "s"}.`);
      setError("");
      queryClient.invalidateQueries({ queryKey: ["assignment-roster", assignment.id] });
    },
    onError: (err) => setError(friendlyError(err, "Re-grading could not be started.")),
  });

  const regradeOneMutation = useMutation({
    mutationFn: async (sid) => (await api.post(`/assignments/submissions/${sid}/regrade`)).data,
    onSuccess: () => {
      setNotice("Re-grading that submission.");
      setError("");
      queryClient.invalidateQueries({ queryKey: ["assignment-roster", assignment.id] });
    },
    onError: (err) => setError(friendlyError(err, "That submission could not be re-graded.")),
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
      queryClient.invalidateQueries({ queryKey: ["assignment-roster", assignment.id] });
    },
    onError: (err) => setError(friendlyError(err, "The score could not be changed.")),
  });

  const updateCriterion = (index, field, value) => {
    setCriteria((prev) =>
      prev.map((c, i) => (i === index ? { ...c, [field]: value } : c))
    );
  };

  return (
    <div>
      <BackLink />

      <div style={{ ...CARD, marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
          <div>
            <h1 style={{ fontSize: 20, fontWeight: 700, color: "#1A202C", margin: 0 }}>
              {assignment.title}
            </h1>
            <div style={{ fontSize: 12.5, color: "#718096", marginTop: 6 }}>
              {assignment.total_marks} marks · due {formatDate(assignment.due_at)}
              {assignment.cutoff_at && ` · closes ${formatDate(assignment.cutoff_at)}`}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {assignment.status === "draft" && (
              <button
                type="button"
                style={BTN_PRIMARY}
                onClick={() => publishMutation.mutate()}
                disabled={publishMutation.isPending}
              >
                <Send size={14} strokeWidth={2} />
                {publishMutation.isPending ? "Publishing…" : "Publish"}
              </button>
            )}
            {assignment.status === "active" && (
              <button type="button" style={BTN_SECONDARY} onClick={() => closeMutation.mutate()}>
                Close
              </button>
            )}
            <button
              type="button"
              style={BTN_SECONDARY}
              onClick={() => regradeAllMutation.mutate()}
              disabled={regradeAllMutation.isPending}
            >
              <RefreshCw size={14} strokeWidth={2} />
              Re-grade all
            </button>
          </div>
        </div>

        <p style={{ fontSize: 13.5, color: "#2D3748", marginTop: 14, whiteSpace: "pre-wrap", lineHeight: 1.6 }}>
          {assignment.instructions}
        </p>
      </div>

      {notice && (
        <div style={{ marginBottom: 16 }}>
          <ErrorNotice message={notice} tone="warning" compact onDismiss={() => setNotice("")} />
        </div>
      )}
      {error && (
        <div style={{ marginBottom: 16 }}>
          <ErrorNotice message={error} compact onDismiss={() => setError("")} />
        </div>
      )}

      <div style={{ ...CARD, marginBottom: 16 }}>
        <h2 style={{ fontSize: 15, fontWeight: 600, color: "#1A202C", margin: 0 }}>
          Assignment file
        </h2>
        <p style={{ fontSize: 12.5, color: "#718096", margin: "4px 0 0" }}>
          The worksheet or brief students download. Optional — the instructions
          above may be enough.
        </p>
        {assignment.brief && (
          <button
            type="button"
            style={{ ...BTN_SECONDARY, marginTop: 12 }}
            onClick={() =>
              downloadFile(
                `/assignments/${assignment.id}/brief`,
                assignment.brief.filename,
                setError
              )
            }
          >
            <Download size={14} strokeWidth={2} />
            Download current file
          </button>
        )}
        <DocumentUpload
          endpoint={`/assignments/${assignment.id}/brief`}
          document={
            assignment.brief
              ? { ...assignment.brief, extraction_status: null, word_count: 0 }
              : null
          }
          title="Upload the file students will download"
          hint="PDF, Word (.docx) or text, up to 10 MB. You can replace it at any time."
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
      </div>

      <div style={{ ...CARD, marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <h2 style={{ fontSize: 15, fontWeight: 600, color: "#1A202C", margin: 0 }}>Rubric</h2>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              style={BTN_SECONDARY}
              onClick={() => generateMutation.mutate()}
              disabled={generateMutation.isPending || anyGraded}
            >
              <Sparkles size={14} strokeWidth={2} />
              {generateMutation.isPending ? "Drafting…" : "Generate with AI"}
            </button>
            <button
              type="button"
              style={BTN_PRIMARY}
              onClick={() => rubricMutation.mutate()}
              disabled={rubricMutation.isPending || anyGraded}
            >
              {rubricMutation.isPending ? "Saving…" : "Save rubric"}
            </button>
          </div>
        </div>

        {anyGraded && (
          <div
            style={{
              marginTop: 12,
              display: "flex",
              alignItems: "flex-start",
              gap: 8,
              padding: "10px 12px",
              borderRadius: 6,
              background: "#FFFAF0",
              border: "1px solid #FBD38D",
              color: "#C05621",
              fontSize: 12.5,
              lineHeight: 1.5,
            }}
          >
            <AlertTriangle size={14} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} />
            Work has already been marked against this rubric, so its criteria and marks are
            locked. Change an individual result instead.
          </div>
        )}

        <div style={{ marginTop: 14, display: "grid", gap: 10 }}>
          {criteria.map((c, i) => (
            <div
              key={c.id || i}
              style={{
                display: "grid",
                gridTemplateColumns: "1.2fr 1.6fr 1.4fr 80px",
                gap: 10,
                alignItems: "center",
              }}
            >
              <input
                style={INPUT}
                value={c.criterion_name}
                placeholder="Criterion"
                disabled={anyGraded}
                onChange={(e) => updateCriterion(i, "criterion_name", e.target.value)}
              />
              <input
                style={INPUT}
                value={c.description}
                placeholder="What you are looking for"
                disabled={anyGraded}
                onChange={(e) => updateCriterion(i, "description", e.target.value)}
              />
              <input
                style={INPUT}
                value={c.keywords}
                placeholder="keywords, comma separated"
                disabled={anyGraded}
                onChange={(e) => updateCriterion(i, "keywords", e.target.value)}
              />
              <input
                style={INPUT}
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

        {!anyGraded && (
          <button
            type="button"
            style={{ ...BTN_SECONDARY, marginTop: 12 }}
            onClick={() =>
              setCriteria([
                ...criteria,
                { criterion_name: "", description: "", keywords: "", marks: 1, weight: 1 },
              ])
            }
          >
            Add criterion
          </button>
        )}

        <div
          style={{
            marginTop: 12,
            fontSize: 12.5,
            color: Math.abs(criteriaTotal - assignment.total_marks) > 0.01 ? "#C05621" : "#718096",
            fontWeight: 500,
          }}
        >
          Criteria total {criteriaTotal || 0} of {assignment.total_marks} marks
          {Math.abs(criteriaTotal - assignment.total_marks) > 0.01 &&
            " — marks will be scaled to the assignment total."}
        </div>
      </div>

      <div style={CARD}>
        <h2 style={{ fontSize: 15, fontWeight: 600, color: "#1A202C", margin: "0 0 14px" }}>
          Submissions
        </h2>

        {roster.isLoading && <div style={{ fontSize: 13, color: "#718096" }}>Loading…</div>}
        {roster.isError && (
          <ErrorNotice
            message={friendlyError(roster.error, "The class list could not be loaded.")}
            onRetry={() => roster.refetch()}
          />
        )}

        {roster.data && (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ textAlign: "left", color: "#718096", fontSize: 11.5, textTransform: "uppercase" }}>
                  <th style={{ padding: "8px 10px" }}>Roll</th>
                  <th style={{ padding: "8px 10px" }}>Student</th>
                  <th style={{ padding: "8px 10px" }}>State</th>
                  <th style={{ padding: "8px 10px" }}>Words</th>
                  <th style={{ padding: "8px 10px" }}>Mark</th>
                  <th style={{ padding: "8px 10px" }} />
                </tr>
              </thead>
              <tbody>
                {roster.data.map((row) => (
                  <tr key={row.student_id} style={{ borderTop: "1px solid #EDF2F7" }}>
                    <td style={{ padding: "10px" }}>{row.roll_number}</td>
                    <td style={{ padding: "10px", fontWeight: 500, color: "#1A202C" }}>
                      {row.full_name}
                      {row.is_late && (
                        <span style={{ color: "#C05621", fontSize: 11, marginLeft: 6 }}>late</span>
                      )}
                    </td>
                    <td style={{ padding: "10px", color: "#4A5568" }}>
                      {STATE_LABEL[row.state] || row.state}
                      {row.needs_review && (
                        <span style={{ color: "#C05621", fontSize: 11, marginLeft: 6 }}>
                          needs review
                        </span>
                      )}
                    </td>
                    <td style={{ padding: "10px", color: "#718096" }}>{row.word_count ?? "—"}</td>
                    <td style={{ padding: "10px", fontWeight: 600, color: "#1A202C" }}>
                      {row.total_score != null
                        ? `${row.total_score} / ${assignment.total_marks}`
                        : "—"}
                      {row.raw_score != null && row.raw_score !== row.total_score && (
                        <span style={{ color: "#A0AEC0", fontWeight: 400, fontSize: 11.5 }}>
                          {" "}
                          (rubric {row.raw_score})
                        </span>
                      )}
                    </td>
                    <td style={{ padding: "10px", whiteSpace: "nowrap" }}>
                      {row.submission_id && (
                        <>
                          <a
                            href={`${api.defaults.baseURL}/assignments/submissions/${row.submission_id}/document`}
                            onClick={async (e) => {
                              e.preventDefault();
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
                                setError(friendlyError(err, "That document could not be downloaded."));
                              }
                            }}
                            style={{ color: "#4A90E2", marginRight: 12, fontSize: 12.5 }}
                          >
                            <Download size={13} strokeWidth={2} style={{ verticalAlign: "-2px" }} /> File
                          </a>
                          {row.state === "evaluated" && (
                            <button
                              type="button"
                              onClick={() => {
                                setOverrideFor(row.submission_id);
                                setOverrideScore(String(row.total_score ?? ""));
                              }}
                              style={{
                                background: "none",
                                border: "none",
                                color: "#4A90E2",
                                fontSize: 12.5,
                                cursor: "pointer",
                                padding: 0,
                                marginRight: 12,
                              }}
                            >
                              Change mark
                            </button>
                          )}
                          {(row.state === "grading_failed" || row.state === "submitted") && (
                            <button
                              type="button"
                              onClick={() => regradeOneMutation.mutate(row.submission_id)}
                              style={{
                                background: "none",
                                border: "none",
                                color: "#4A90E2",
                                fontSize: 12.5,
                                cursor: "pointer",
                                padding: 0,
                              }}
                            >
                              Re-grade
                            </button>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {overrideFor && (
          <div style={{ marginTop: 16, padding: 14, background: "#F7FAFC", borderRadius: 8, border: "1px solid #E2E8F0" }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: "#1A202C", marginBottom: 10 }}>
              Change this mark
            </div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
              <div style={{ width: 120 }}>
                <input
                  style={INPUT}
                  type="number"
                  min="0"
                  max={assignment.total_marks}
                  step="0.5"
                  value={overrideScore}
                  onChange={(e) => setOverrideScore(e.target.value)}
                />
              </div>
              <div style={{ flex: 1, minWidth: 200 }}>
                <input
                  style={INPUT}
                  placeholder="Reason (recorded with the change)"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                />
              </div>
              <button
                type="button"
                style={BTN_PRIMARY}
                onClick={() => overrideMutation.mutate()}
                disabled={overrideMutation.isPending || !overrideScore}
              >
                Save
              </button>
              <button type="button" style={BTN_SECONDARY} onClick={() => setOverrideFor(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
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
        return (await api.get(`/assignments/${assignment.id}/my-submission`)).data;
      } catch (err) {
        if (err.response?.status === 404) return null;
        throw err;
      }
    },
    refetchInterval: (query) => (query.state.data?.status === "submitted" ? 4000 : false),
  });

  const evaluation = useQuery({
    queryKey: ["my-assignment-evaluation", submission.data?.id],
    enabled: submission.data?.status === "evaluated",
    queryFn: async () =>
      (await api.get(`/assignments/submissions/${submission.data.id}`)).data,
  });

  const turnInMutation = useMutation({
    mutationFn: async () => (await api.post(`/assignments/${assignment.id}/turn-in`)).data,
    onSuccess: () => {
      setError("");
      queryClient.invalidateQueries({ queryKey: ["my-assignment-submission", assignment.id] });
      queryClient.invalidateQueries({ queryKey: ["student-assignments"] });
    },
    onError: (err) => setError(friendlyError(err, "This could not be turned in.")),
  });

  const current = submission.data;
  const isDraft = !current || current.status === "in_progress";
  const document = current?.document || null;
  const gradeable = document && ["ok", "low_quality"].includes(document.extraction_status);

  return (
    <div>
      <BackLink />

      <div style={{ ...CARD, marginBottom: 16 }}>
        <h1 style={{ fontSize: 20, fontWeight: 700, color: "#1A202C", margin: 0 }}>
          {assignment.title}
        </h1>
        <div style={{ fontSize: 12.5, color: "#718096", marginTop: 6 }}>
          {assignment.total_marks} marks · due {formatDate(assignment.due_at)}
          {assignment.cutoff_at && ` · closes ${formatDate(assignment.cutoff_at)}`}
        </div>
        <p style={{ fontSize: 13.5, color: "#2D3748", marginTop: 14, whiteSpace: "pre-wrap", lineHeight: 1.6 }}>
          {assignment.instructions}
        </p>
      </div>

      <BriefCard assignment={assignment} onError={setError} />

      {assignment.criteria?.length > 0 && (
        <div style={{ ...CARD, marginBottom: 16 }}>
          <h2 style={{ fontSize: 15, fontWeight: 600, color: "#1A202C", margin: "0 0 12px" }}>
            How this is marked
          </h2>
          <div style={{ display: "grid", gap: 8 }}>
            {assignment.criteria.map((c) => (
              <div
                key={c.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 12,
                  padding: "9px 12px",
                  background: "#F7FAFC",
                  borderRadius: 6,
                  fontSize: 13,
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, color: "#1A202C" }}>{c.criterion_name}</div>
                  <div style={{ color: "#718096", fontSize: 12.5 }}>{c.description}</div>
                </div>
                <div style={{ fontWeight: 600, color: "#4A5568", whiteSpace: "nowrap" }}>
                  {c.marks} marks
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div style={{ marginBottom: 16 }}>
          <ErrorNotice message={error} compact onDismiss={() => setError("")} />
        </div>
      )}

      {current?.status === "evaluated" && (
        <div style={{ ...CARD, marginBottom: 16 }}>
          <h2 style={{ fontSize: 15, fontWeight: 600, color: "#1A202C", margin: "0 0 10px" }}>
            Your mark
          </h2>
          <div style={{ fontSize: 26, fontWeight: 700, color: "#276749" }}>
            {current.total_score} <span style={{ fontSize: 16, color: "#718096" }}>/ {assignment.total_marks}</span>
          </div>
          {current.raw_score != null && current.raw_score !== current.total_score && (
            <div style={{ fontSize: 12.5, color: "#718096", marginTop: 4 }}>
              Rubric score {current.raw_score}, scaled to the assignment total.
            </div>
          )}
          {current.is_late && (
            <div style={{ fontSize: 12.5, color: "#C05621", marginTop: 6 }}>
              This was handed in after the due date.
            </div>
          )}
        </div>
      )}

      {current?.status === "submitted" && (
        <div style={{ marginBottom: 16 }}>
          <ErrorNotice
            message="Turned in. Marking is running now — this page will update when it finishes."
            tone="warning"
            compact
          />
        </div>
      )}

      {current?.status === "grading_failed" && (
        <div style={{ marginBottom: 16 }}>
          <ErrorNotice
            message="Your work was turned in, but automatic marking could not complete. Your teacher can see this and will mark it."
            compact
          />
        </div>
      )}

      {isDraft && (
        <div style={CARD}>
          <DocumentUpload
            endpoint={`/assignments/${assignment.id}/document`}
            document={document}
            hint="PDF, Word (.docx) or text, up to 10 MB. You can replace it until you turn it in."
            statusCopyOverrides={{
              no_text: {
                tone: "warn",
                text: "No selectable text was found in this file, so it will be sent directly to the AI model for grading and flagged for your teacher to review.",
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

          {document && (
            <div
              style={{
                marginTop: 16,
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "11px 14px",
                borderRadius: 6,
                background: "#FFFAF0",
                border: "1px solid #FBD38D",
                color: "#C05621",
                fontSize: 13,
                fontWeight: 500,
              }}
            >
              <AlertTriangle size={15} strokeWidth={2} style={{ flexShrink: 0 }} />
              Not turned in yet. Your work is only marked once you turn it in.
            </div>
          )}

          <button
            type="button"
            style={{ ...BTN_PRIMARY, marginTop: 16, opacity: gradeable ? 1 : 0.5 }}
            disabled={!gradeable || turnInMutation.isPending}
            onClick={() => turnInMutation.mutate()}
          >
            <Send size={14} strokeWidth={2} />
            {turnInMutation.isPending ? "Turning in…" : "Turn in — this is final"}
          </button>
        </div>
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
  });

  if (assignment.isLoading) {
    return <div style={{ fontSize: 13, color: "#718096" }}>Loading…</div>;
  }

  if (assignment.isError) {
    return (
      <div>
        <BackLink />
        <ErrorNotice
          message={friendlyError(assignment.error, "This assignment could not be loaded.")}
          onRetry={() => assignment.refetch()}
        />
      </div>
    );
  }

  return isTeacher ? (
    <TeacherView assignment={assignment.data} refetchAssignment={assignment.refetch} />
  ) : (
    <StudentView assignment={assignment.data} />
  );
};

export default AssignmentDetail;
