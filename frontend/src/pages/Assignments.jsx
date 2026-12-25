import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Plus, NotebookPen, ChevronRight } from "lucide-react";
import api from "../api/api";
import { useApp } from "../hooks/useApp";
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
  Select,
  SkeletonRows,
  Textarea,
} from "../components/ui";

const STATE_COPY = {
  not_started: { label: "Not started", tone: "neutral" },
  draft: { label: "Not turned in", tone: "warning" },
  closed: { label: "Closed", tone: "danger" },
  submitted: { label: "Grading...", tone: "info" },
  evaluated: { label: "Marked", tone: "success" },
  grading_failed: { label: "Grading failed", tone: "danger" },
};

const ASSIGNMENT_STATUS = {
  draft: { label: "Draft", tone: "neutral" },
  active: { label: "Open", tone: "success" },
  closed: { label: "Closed", tone: "danger" },
};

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
    onError: (err) =>
      setFormError(friendlyError(err, "This assignment could not be created.")),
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
    if (
      form.due_at &&
      form.cutoff_at &&
      new Date(form.cutoff_at) < new Date(form.due_at)
    ) {
      nextErrors.cutoff_at = "Closing date must be after the due date.";
    }
    if (!form.instructions.trim()) {
      nextErrors.instructions = "Enter task instructions.";
    }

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
        cutoff_at: form.cutoff_at
          ? new Date(form.cutoff_at).toISOString()
          : null,
      },
      file: briefFile,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--color-text)] m-0"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Assignments
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1 mb-0">
            Work students hand in as a document, graded against your rubric.
          </p>
        </div>
        <Button onClick={() => setShowForm((v) => !v)}>
          <Plus size={16} />
          New assignment
        </Button>
      </div>

      {showForm && (
        <Card className="animate-fade-in">
          <h2
            className="text-lg font-bold text-[var(--color-text)] m-0 mb-4"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Create assignment draft
          </h2>
          <form onSubmit={submit} noValidate className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <FormField label="Title" error={fieldErrors.title}>
                <Input
                  ref={fieldRefs.title}
                  error={Boolean(fieldErrors.title)}
                  value={form.title}
                  onChange={(e) => updateField("title", e.target.value)}
                  placeholder="Lab report 1"
                />
              </FormField>
              <FormField label="Class" error={fieldErrors.section_id}>
                <Select
                  ref={fieldRefs.section_id}
                  error={Boolean(fieldErrors.section_id)}
                  value={form.section_id}
                  onChange={(e) => updateField("section_id", e.target.value)}
                >
                  <option value="">Choose a class</option>
                  {(sections.data || []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} · {s.department}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Total marks" error={fieldErrors.total_marks}>
                <Input
                  ref={fieldRefs.total_marks}
                  error={Boolean(fieldErrors.total_marks)}
                  type="number"
                  min="1"
                  step="0.5"
                  value={form.total_marks}
                  onChange={(e) => updateField("total_marks", e.target.value)}
                />
              </FormField>
              <FormField label="Due date" error={fieldErrors.due_at}>
                <Input
                  ref={fieldRefs.due_at}
                  error={Boolean(fieldErrors.due_at)}
                  type="datetime-local"
                  value={form.due_at}
                  onChange={(e) => updateField("due_at", e.target.value)}
                />
              </FormField>
              <FormField
                label="Closes (optional)"
                error={fieldErrors.cutoff_at}
                hint="Practice remains available even after this date."
              >
                <Input
                  ref={fieldRefs.cutoff_at}
                  error={Boolean(fieldErrors.cutoff_at)}
                  type="datetime-local"
                  value={form.cutoff_at}
                  onChange={(e) => updateField("cutoff_at", e.target.value)}
                />
              </FormField>
            </div>

            <FormField label="Instructions" error={fieldErrors.instructions}>
              <Textarea
                ref={fieldRefs.instructions}
                rows={4}
                error={Boolean(fieldErrors.instructions)}
                value={form.instructions}
                onChange={(e) => updateField("instructions", e.target.value)}
                placeholder="Describe expectations and submission format..."
              />
            </FormField>

            <FormField
              label="Assignment file (optional)"
              hint="PDF, Word, text or source code, up to 10 MB. Students can download this file."
            >
              <input
                type="file"
                accept=".pdf,.docx,.txt,.md,.csv,.json,.ipynb,.xml,.html,.css,.js,.jsx,.ts,.tsx,.py,.java,.c,.h,.cpp,.hpp,.cs,.php,.rb,.go,.rs,.swift,.kt,.kts,.scala,.sh,.bat,.ps1,.sql,.yaml,.yml,.toml,.ini,.log"
                onChange={(event) =>
                  setBriefFile(event.target.files?.[0] || null)
                }
                className="block w-full text-xs sm:text-sm text-[var(--color-text-secondary)] file:mr-3 file:px-3.5 file:py-2 file:rounded-[var(--radius-sm)] file:border file:border-[var(--color-border)] file:bg-[var(--color-surface-subtle)] file:text-[var(--color-text)] file:text-xs file:font-semibold file:cursor-pointer"
              />
            </FormField>

            <FormField
              label="Model answer (optional)"
              hint="The rubric generator writes criteria from this reference answer."
            >
              <Textarea
                rows={3}
                value={form.model_answer}
                onChange={(e) =>
                  setForm({ ...form, model_answer: e.target.value })
                }
                placeholder="Outline the expected solution..."
              />
            </FormField>

            {formError && (
              <ErrorNotice
                message={formError}
                compact
                onDismiss={() => setFormError("")}
              />
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <Button type="submit" loading={createMutation.isPending}>
                {createMutation.isPending ? "Creating..." : "Create as draft"}
              </Button>
              <Button variant="secondary" onClick={() => setShowForm(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      )}

      {assignments.isError && (
        <ErrorNotice
          message={friendlyError(
            assignments.error,
            "Assignments could not be loaded."
          )}
          onRetry={() => assignments.refetch()}
        />
      )}

      {assignments.isLoading && <SkeletonRows count={3} height={84} />}

      {assignments.data?.length === 0 && (
        <EmptyState
          icon={NotebookPen}
          title="No assignments yet"
          description="Create an assignment to collect documents and evaluate work with a rubric."
          actionLabel="New assignment"
          onAction={() => setShowForm(true)}
        />
      )}

      <div className="grid gap-3.5">
        {(assignments.data || []).map((a) => {
          const st = ASSIGNMENT_STATUS[a.status] || ASSIGNMENT_STATUS.draft;
          return (
            <Link key={a.id} to={`/assignments/${a.id}`} className="block">
              <Card
                interactive
                className="flex items-center justify-between gap-4"
              >
                <div className="min-w-0 flex-1">
                  <div
                    className="text-base font-bold text-[var(--color-text)] truncate"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {a.title}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--color-text-muted)] mt-1.5 tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarClock size={13} />
                      Due {formatDate(a.due_at)}
                    </span>
                    <span>{a.total_marks} marks</span>
                    <span>{a.criteria.length} criteria</span>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <Badge tone={st.tone}>{st.label}</Badge>
                  <ChevronRight
                    size={16}
                    className="text-[var(--color-text-muted)]"
                  />
                </div>
              </Card>
            </Link>
          );
        })}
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
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--color-text)] m-0"
          style={{ fontFamily: "var(--font-display)" }}
        >
          My Assignments
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1 mb-0">
          Upload your work as a PDF, Word document, text, or source file.
        </p>
      </div>

      {available.isError && (
        <ErrorNotice
          message={friendlyError(
            available.error,
            "Assignments could not be loaded."
          )}
          onRetry={() => available.refetch()}
        />
      )}

      {available.isLoading && <SkeletonRows count={3} height={84} />}

      {available.data?.length === 0 && (
        <EmptyState
          icon={NotebookPen}
          title="Nothing due right now"
          description="Published assignments for your sections will appear here."
        />
      )}

      <div className="grid gap-3.5">
        {(available.data || []).map((a) => {
          const state = STATE_COPY[a.state] || STATE_COPY.not_started;
          return (
            <Link key={a.id} to={`/assignments/${a.id}`} className="block">
              <Card
                interactive
                className="flex items-center justify-between gap-4"
              >
                <div className="min-w-0 flex-1">
                  <div
                    className="text-base font-bold text-[var(--color-text)] truncate"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {a.title}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--color-text-muted)] mt-1.5 tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarClock size={13} />
                      Due {formatDate(a.due_at)}
                    </span>
                    <span>Out of {a.total_marks}</span>
                  </div>
                  {a.state === "evaluated" && a.total_score != null && (
                    <div className="text-sm font-bold text-[var(--color-success)] mt-1.5 tabular-nums">
                      Score: {a.total_score} / {a.total_marks}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <Badge tone={state.tone}>{state.label}</Badge>
                  <ChevronRight
                    size={16}
                    className="text-[var(--color-text-muted)]"
                  />
                </div>
              </Card>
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
