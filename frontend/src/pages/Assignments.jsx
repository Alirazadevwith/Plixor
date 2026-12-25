import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Plus } from "lucide-react";
import api from "../api/api";
import { useApp } from "../hooks/useApp";
import ErrorNotice from "../components/ErrorNotice";
import FieldError, { fieldInputStyle, focusFirstInvalid } from "../components/FieldError";
import friendlyError from "../lib/errors";

const CARD = {
  background: "#FFFFFF",
  border: "1px solid #E2E8F0",
  borderRadius: 10,
  padding: 20,
};

const LABEL = { fontSize: 12, fontWeight: 600, color: "#4A5568", marginBottom: 6, display: "block" };
const INPUT = {
  width: "100%",
  padding: "9px 11px",
  border: "1px solid #CBD5E0",
  borderRadius: 6,
  fontSize: 13,
  fontFamily: "inherit",
  boxSizing: "border-box",
};

const STATE_COPY = {
  not_started: { label: "Not started", bg: "#F7FAFC", color: "#718096", border: "#E2E8F0" },
  draft: { label: "Not turned in", bg: "#FFFAF0", color: "#C05621", border: "#FBD38D" },
  closed: { label: "Closed", bg: "#FFF5F5", color: "#C53030", border: "#FED7D7" },
  submitted: { label: "Grading…", bg: "#EBF4FF", color: "#2C5F8A", border: "#BEE3F8" },
  evaluated: { label: "Marked", bg: "#F0FFF4", color: "#276749", border: "#C6F6D5" },
  grading_failed: { label: "Grading failed", bg: "#FFF5F5", color: "#C53030", border: "#FED7D7" },
};

const ASSIGNMENT_STATUS = {
  draft: { label: "Draft", bg: "#F7FAFC", color: "#718096", border: "#E2E8F0" },
  active: { label: "Open", bg: "#F0FFF4", color: "#276749", border: "#C6F6D5" },
  closed: { label: "Closed", bg: "#FFF5F5", color: "#C53030", border: "#FED7D7" },
};

const Pill = ({ tone }) => (
  <span
    style={{
      padding: "3px 10px",
      borderRadius: 12,
      fontSize: 11,
      fontWeight: 600,
      background: tone.bg,
      color: tone.color,
      border: `1px solid ${tone.border}`,
      whiteSpace: "nowrap",
    }}
  >
    {tone.label}
  </span>
);

const formatDate = (value) =>
  value
    ? new Date(value).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";

const TeacherAssignments = () => {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [briefFile, setBriefFile] = useState(null);
  const [form, setForm] = useState({
    title: "",
    instructions: "",
    model_answer: "",
    total_marks: 10,
    section_id: "",
    due_at: "",
    cutoff_at: "",
  });
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const fieldRefs = {
    title: useRef(null),
    section_id: useRef(null),
    total_marks: useRef(null),
    due_at: useRef(null),
    cutoff_at: useRef(null),
    instructions: useRef(null),
  };

  const updateField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const assignments = useQuery({
    queryKey: ["assignments"],
    queryFn: async () => (await api.get("/assignments")).data,
    refetchInterval: 15000,
  });

  const sections = useQuery({
    queryKey: ["sections"],
    queryFn: async () => (await api.get("/sections")).data,
  });

  const createMutation = useMutation({
    mutationFn: async ({ payload, file }) => {
      const assignment = (await api.post("/assignments", payload)).data;
      if (file) {
        const formData = new FormData();
        formData.append("file", file);
        await api.post(`/assignments/${assignment.id}/brief`, formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      }
      return assignment;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["assignments"] });
      setShowForm(false);
      setFormError("");
      setFieldErrors({});
      setBriefFile(null);
      setForm({
        title: "",
        instructions: "",
        model_answer: "",
        total_marks: 10,
        section_id: "",
        due_at: "",
        cutoff_at: "",
      });
    },
    onError: (err) => setFormError(friendlyError(err, "This assignment could not be created.")),
  });

  const submit = (e) => {
    e.preventDefault();
    setFormError("");
    const nextErrors = {};
    if (!form.title.trim()) nextErrors.title = "Enter a title.";
    if (!form.section_id) nextErrors.section_id = "Choose a class.";
    if (!form.total_marks || Number(form.total_marks) < 1) {
      nextErrors.total_marks = "Enter at least 1 mark.";
    }
    if (!form.due_at) nextErrors.due_at = "Choose a due date.";
    if (form.due_at && form.cutoff_at && new Date(form.cutoff_at) < new Date(form.due_at)) {
      nextErrors.cutoff_at = "Closing date must be after the due date.";
    }
    if (!form.instructions.trim()) nextErrors.instructions = "Enter task instructions.";

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      focusFirstInvalid(nextErrors, fieldRefs);
      return;
    }

    setFieldErrors({});
    createMutation.mutate({
      payload: {
        title: form.title.trim(),
        instructions: form.instructions.trim(),
        model_answer: form.model_answer || null,
        total_marks: Number(form.total_marks),
        section_id: form.section_id,
        due_at: new Date(form.due_at).toISOString(),
        cutoff_at: form.cutoff_at ? new Date(form.cutoff_at).toISOString() : null,
      },
      file: briefFile,
    });
  };

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 20,
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, color: "#1A202C", margin: 0 }}>
            Assignments
          </h1>
          <p style={{ fontSize: 13, color: "#718096", margin: "4px 0 0" }}>
            Work students hand in as a document, marked against your rubric.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 7,
            padding: "9px 16px",
            borderRadius: 6,
            border: "none",
            background: "#4A90E2",
            color: "#FFFFFF",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          <Plus size={15} strokeWidth={2.5} />
          New assignment
        </button>
      </div>

      {showForm && (
        <form onSubmit={submit} noValidate style={{ ...CARD, marginBottom: 20 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
            <div>
              <label style={LABEL}>Title</label>
              <input
                ref={fieldRefs.title}
                aria-invalid={Boolean(fieldErrors.title)}
                style={fieldInputStyle(INPUT, Boolean(fieldErrors.title))}
                value={form.title}
                onChange={(e) => updateField("title", e.target.value)}
              />
              <FieldError message={fieldErrors.title} />
            </div>
            <div>
              <label style={LABEL}>Class</label>
              <select
                ref={fieldRefs.section_id}
                aria-invalid={Boolean(fieldErrors.section_id)}
                style={fieldInputStyle(INPUT, Boolean(fieldErrors.section_id))}
                value={form.section_id}
                onChange={(e) => updateField("section_id", e.target.value)}
              >
                <option value="">Choose a class</option>
                {(sections.data || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {s.department}
                  </option>
                ))}
              </select>
              <FieldError message={fieldErrors.section_id} />
            </div>
            <div>
              <label style={LABEL}>Total marks</label>
              <input
                ref={fieldRefs.total_marks}
                aria-invalid={Boolean(fieldErrors.total_marks)}
                style={fieldInputStyle(INPUT, Boolean(fieldErrors.total_marks))}
                type="number"
                min="1"
                step="0.5"
                value={form.total_marks}
                onChange={(e) => updateField("total_marks", e.target.value)}
              />
              <FieldError message={fieldErrors.total_marks} />
            </div>
            <div>
              <label style={LABEL}>Due date</label>
              <input
                ref={fieldRefs.due_at}
                aria-invalid={Boolean(fieldErrors.due_at)}
                style={fieldInputStyle(INPUT, Boolean(fieldErrors.due_at))}
                type="datetime-local"
                value={form.due_at}
                onChange={(e) => updateField("due_at", e.target.value)}
              />
              <FieldError message={fieldErrors.due_at} />
            </div>
            <div>
              <label style={LABEL}>Closes (optional)</label>
              <input
                ref={fieldRefs.cutoff_at}
                aria-invalid={Boolean(fieldErrors.cutoff_at)}
                style={fieldInputStyle(INPUT, Boolean(fieldErrors.cutoff_at))}
                type="datetime-local"
                value={form.cutoff_at}
                onChange={(e) => updateField("cutoff_at", e.target.value)}
              />
              <FieldError message={fieldErrors.cutoff_at} />
              <div style={{ fontSize: 11, color: "#A0AEC0", marginTop: 4 }}>
                Practice remains available even after this date.
              </div>
            </div>
          </div>

          <div style={{ marginTop: 14 }}>
            <label style={LABEL}>Instructions</label>
            <textarea
              ref={fieldRefs.instructions}
              aria-invalid={Boolean(fieldErrors.instructions)}
              style={fieldInputStyle({ ...INPUT, minHeight: 90, resize: "vertical" }, Boolean(fieldErrors.instructions))}
              value={form.instructions}
              onChange={(e) => updateField("instructions", e.target.value)}
            />
            <FieldError message={fieldErrors.instructions} />
          </div>

          <div style={{ marginTop: 14 }}>
            <label style={LABEL}>Assignment file (optional)</label>
            <input
              type="file"
              accept=".pdf,.docx,.txt,.md,.csv,.json,.ipynb,.xml,.html,.css,.js,.jsx,.ts,.tsx,.py,.java,.c,.h,.cpp,.hpp,.cs,.php,.rb,.go,.rs,.swift,.kt,.kts,.scala,.sh,.bat,.ps1,.sql,.yaml,.yml,.toml,.ini,.log"
              onChange={(event) => setBriefFile(event.target.files?.[0] || null)}
              style={{ ...INPUT, padding: "7px 11px", background: "#FFFFFF" }}
            />
            <div style={{ fontSize: 11, color: "#A0AEC0", marginTop: 4 }}>
              PDF, Word, text or source code, up to 10 MB. Students can download this file.
            </div>
          </div>

          <div style={{ marginTop: 14 }}>
            <label style={LABEL}>Model answer (optional)</label>
            <textarea
              style={{ ...INPUT, minHeight: 70, resize: "vertical" }}
              value={form.model_answer}
              onChange={(e) => setForm({ ...form, model_answer: e.target.value })}
            />
            <div style={{ fontSize: 11, color: "#A0AEC0", marginTop: 4 }}>
              The rubric generator writes from this.
            </div>
          </div>

          {formError && (
            <div style={{ marginTop: 14 }}>
              <ErrorNotice message={formError} compact onDismiss={() => setFormError("")} />
            </div>
          )}

          <div style={{ marginTop: 16, display: "flex", gap: 10 }}>
            <button
              type="submit"
              disabled={createMutation.isPending}
              style={{
                padding: "9px 18px",
                borderRadius: 6,
                border: "none",
                background: "#4A90E2",
                color: "#FFFFFF",
                fontSize: 13,
                fontWeight: 600,
                cursor: createMutation.isPending ? "wait" : "pointer",
              }}
            >
              {createMutation.isPending ? "Creating…" : "Create as draft"}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              style={{
                padding: "9px 18px",
                borderRadius: 6,
                border: "1px solid #CBD5E0",
                background: "#FFFFFF",
                color: "#4A5568",
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {assignments.isError && (
        <ErrorNotice
          message={friendlyError(assignments.error, "Assignments could not be loaded.")}
          onRetry={() => assignments.refetch()}
        />
      )}

      {assignments.isLoading && <div style={{ fontSize: 13, color: "#718096" }}>Loading…</div>}

      {assignments.data?.length === 0 && (
        <div style={{ ...CARD, textAlign: "center", color: "#718096", fontSize: 13 }}>
          No assignments yet. Create one to collect written work.
        </div>
      )}

      <div style={{ display: "grid", gap: 12 }}>
        {(assignments.data || []).map((a) => (
          <Link
            key={a.id}
            to={`/assignments/${a.id}`}
            style={{ ...CARD, textDecoration: "none", display: "block" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 600, color: "#1A202C" }}>{a.title}</div>
                <div style={{ fontSize: 12, color: "#718096", marginTop: 4, display: "flex", alignItems: "center", gap: 6 }}>
                  <CalendarClock size={13} strokeWidth={2} />
                  Due {formatDate(a.due_at)} · {a.total_marks} marks · {a.criteria.length} criteria
                </div>
              </div>
              <Pill tone={ASSIGNMENT_STATUS[a.status] || ASSIGNMENT_STATUS.draft} />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
};

const StudentAssignments = () => {
  const available = useQuery({
    queryKey: ["student-assignments"],
    queryFn: async () => (await api.get("/assignments/student/available")).data,
    refetchInterval: 15000,
  });

  return (
    <div>
      <h1 style={{ fontSize: 22, fontWeight: 700, color: "#1A202C", margin: 0 }}>My Assignments</h1>
      <p style={{ fontSize: 13, color: "#718096", margin: "4px 0 20px" }}>
        Upload your work as a PDF, Word document or text file.
      </p>

      {available.isError && (
        <ErrorNotice
          message={friendlyError(available.error, "Assignments could not be loaded.")}
          onRetry={() => available.refetch()}
        />
      )}

      {available.isLoading && <div style={{ fontSize: 13, color: "#718096" }}>Loading…</div>}

      {available.data?.length === 0 && (
        <div style={{ ...CARD, textAlign: "center", color: "#718096", fontSize: 13 }}>
          Nothing due right now.
        </div>
      )}

      <div style={{ display: "grid", gap: 12 }}>
        {(available.data || []).map((a) => {
          const state = STATE_COPY[a.state] || STATE_COPY.not_started;
          return (
            <Link
              key={a.id}
              to={`/assignments/${a.id}`}
              style={{ ...CARD, textDecoration: "none", display: "block" }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 600, color: "#1A202C" }}>{a.title}</div>
                  <div style={{ fontSize: 12, color: "#718096", marginTop: 4, display: "flex", alignItems: "center", gap: 6 }}>
                    <CalendarClock size={13} strokeWidth={2} />
                    Due {formatDate(a.due_at)} · out of {a.total_marks}
                  </div>
                  {a.state === "evaluated" && a.total_score != null && (
                    <div style={{ fontSize: 13, fontWeight: 600, color: "#276749", marginTop: 6 }}>
                      {a.total_score} / {a.total_marks}
                        </div>
                  )}
                </div>
                <Pill tone={state} />
              </div>

            </Link>
          );
        })}
      </div>
    </div>
  );
};

const Assignments = () => {
  const { isTeacher } = useApp();
  return isTeacher ? <TeacherAssignments /> : <StudentAssignments />;
};

export default Assignments;
