import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Plus, NotebookPen, ChevronRight, Search, X, FileText, AlertTriangle, BookOpen } from "lucide-react";
import api from "../api/api";
import { useApp } from "../hooks/useApp";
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
  const [statusFilter, setStatusFilter] = useState("All");
  const [assignmentQuery, setAssignmentQuery] = useState("");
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
      setFormError(friendlyError(err, "We couldn't create the assignment. Please try again.")),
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
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1
            className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-text)] m-0"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Assignments
          </h1>
          <p className="hidden text-sm text-[var(--color-text-secondary)] mt-1 mb-0 sm:block">
            Work students hand in as a document, graded against your rubric.
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => setShowForm((v) => !v)}
          aria-label="New assignment"
          title="New assignment"
          className="btn-fx-static -mr-3 h-11 w-11 shrink-0 rounded-l-full rounded-r-none p-0 sm:-mr-6 lg:-mr-8"
        >
          <Plus size={18} />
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
                      {s.name} · {s.department} · {s.subject || "General"}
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
              hint="PDF, Word (DOCX), PowerPoint (PPTX), notebook, text or source code, up to 10 MB. Students can download this file."
            >
              <input
                type="file"
                accept=".pdf,.docx,.pptx,.txt,.md,.csv,.json,.ipynb,.xml,.html,.css,.js,.jsx,.ts,.tsx,.py,.java,.c,.h,.cpp,.hpp,.cs,.php,.rb,.go,.rs,.swift,.kt,.kts,.scala,.sh,.bat,.ps1,.sql,.yaml,.yml,.toml,.ini,.log"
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
            "We couldn't load your assignments. Please try again."
          )}
          onRetry={() => assignments.refetch()}
        />
      )}

      {assignments.isLoading && <SkeletonRows count={3} height={84} />}

      {assignments.data?.length === 0 && (
        <EmptyState
          preset="teacherAssignments"
          onAction={() => setShowForm(true)}
        />
      )}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <FilterTabs
          label="Filter assignments"
          value={statusFilter}
          onChange={setStatusFilter}
          items={["All", "Open", "Closed"]}
          className="self-start"
        />

        <div className="relative w-full md:w-72">
          <Search size={15} className="text-[var(--color-text-muted)] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={assignmentQuery}
            onChange={(event) => setAssignmentQuery(event.target.value)}
            placeholder="Search assignments..."
            className="w-full h-10 pl-9 pr-8 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-card)] text-[13px] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-border)] focus:border-[var(--color-primary)]"
          />
          {assignmentQuery && (
            <button
              type="button"
              onClick={() => setAssignmentQuery("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      <div className="bg-[var(--color-card)] border border-[var(--color-border)] rounded-[var(--radius-lg)] shadow-[var(--shadow-sm)] overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[700px]">
          <thead>
            <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-[12px] font-semibold text-[var(--color-text-muted)]">
              <th className="py-3 px-6">Assignment</th>
              <th className="py-3 px-4">Due date</th>
              <th className="py-3 px-4 text-right">Marks</th>
              <th className="py-3 px-4">Criteria</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-6 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border)] text-[13.5px]">
            {(assignments.data || [])
              .filter((a) => {
                const st = ASSIGNMENT_STATUS[a.status] || ASSIGNMENT_STATUS.draft;
                const matchesStatus = statusFilter === "All" || st.label === statusFilter;
                const query = assignmentQuery.trim().toLowerCase();
                const classDetails = [
                  a.section_department,
                  a.section_subject,
                  a.section_name,
                ].filter(Boolean).join(" · ");
                const matchesQuery =
                  !query ||
                  a.title.toLowerCase().includes(query) ||
                  classDetails.toLowerCase().includes(query);
                return matchesStatus && matchesQuery;
              })
              .map((a) => {
                const st = ASSIGNMENT_STATUS[a.status] || ASSIGNMENT_STATUS.draft;
                return (
                  <tr key={a.id} className="group hover:bg-[var(--color-surface-subtle)] transition-colors">
                    <td className="py-4 px-6">
                      <Link to={`/assignments/${a.id}`} className="block">
                        <span
                          className="block font-bold text-[var(--color-text)] group-hover:text-[var(--color-primary)] transition-colors"
                          style={{ fontFamily: "var(--font-display)" }}
                        >
                          {a.title}
                        </span>
                        <span className="block text-[12.5px] text-[var(--color-text-muted)] mt-0.5">
                          {[a.section_department, a.section_subject, a.section_name]
                            .filter(Boolean)
                            .join(" · ") || "Assignment"}
                        </span>
                      </Link>
                    </td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-[12.5px] text-[var(--color-text-secondary)] tabular-nums">
                        <CalendarClock size={13} />
                        {formatDate(a.due_at)}
                      </span>
                    </td>
                    <td className="py-4 px-4 text-right font-semibold tabular-nums text-[var(--color-text)]">
                      {a.total_marks}
                    </td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      {a.criteria.length === 0 ? (
                        <span className="text-[12.5px] font-semibold text-[var(--color-warning)]">
                          0 criteria
                        </span>
                      ) : (
                        <span className="text-[13px] text-[var(--color-text-secondary)] tabular-nums">
                          {a.criteria.length} {a.criteria.length === 1 ? "criterion" : "criteria"}
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-4">
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </td>
                    <td className="py-4 px-6 text-right">
                      <Link
                        to={`/assignments/${a.id}`}
                        className="inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--color-primary)] whitespace-nowrap"
                      >
                        <span>Open</span>
                        <ChevronRight size={14} className="transition-transform duration-150 group-hover:translate-x-0.5" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>

        {(assignments.data || []).filter((a) => {
          const st = ASSIGNMENT_STATUS[a.status] || ASSIGNMENT_STATUS.draft;
          const matchesStatus = statusFilter === "All" || st.label === statusFilter;
          const query = assignmentQuery.trim().toLowerCase();
          const classDetails = [a.section_department, a.section_subject, a.section_name]
            .filter(Boolean)
            .join(" · ");
          return matchesStatus && (!query || a.title.toLowerCase().includes(query) || classDetails.toLowerCase().includes(query));
        }).length === 0 && (
          <div className="py-12 text-center text-[13.5px] text-[var(--color-text-muted)]">
            No assignments match your current filter.
          </div>
        )}
      </div>
    </div>
  );
};

const StudentAssignments = () => {
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState("All");
  const [subjectFilter, setSubjectFilter] = useState("All Subjects");
  const [assignmentQuery, setAssignmentQuery] = useState("");

  const available = useQuery({
    queryKey: ["student-assignments"],
    queryFn: async () => (await api.get("/assignments/student/available")).data,
    refetchInterval: 15000,
  });

  const assignments = available.data || [];
  const subjectOptions = Array.from(new Set(assignments.map((a) => {
    const department = a.section_department?.trim();
    const subject = a.section_subject?.trim();
    const name = a.section_name?.trim();
    return [department, subject, name].filter(Boolean).join(" · ") || "General";
  })));

  const getTab = (assignment) => {
    if (assignment.state === "grading_failed") return "Review";
    if (assignment.state === "evaluated") return "Marked";
    if (assignment.state === "submitted" && assignment.total_score != null) return "Marked";
    if (assignment.state === "closed" || assignment.status === "closed") return "Closed";
    return "Open";
  };

  const filteredAssignments = assignments.filter((assignment) => {
    const tab = getTab(assignment);
    if (statusFilter !== "All" && tab !== statusFilter) return false;

    const department = assignment.section_department?.trim();
    const subjectName = assignment.section_subject?.trim();
    const name = assignment.section_name?.trim();
    const subject = [department, subjectName, name].filter(Boolean).join(" · ") || "General";
    if (subjectFilter !== "All Subjects" && subject !== subjectFilter) return false;

    const query = assignmentQuery.trim().toLowerCase();
    return !query || assignment.title.toLowerCase().includes(query) || subject.toLowerCase().includes(query);
  });

  const counts = {
    All: assignments.length,
    Open: assignments.filter((a) => getTab(a) === "Open").length,
    Closed: assignments.filter((a) => getTab(a) === "Closed").length,
    Review: assignments.filter((a) => getTab(a) === "Review").length,
    Marked: assignments.filter((a) => getTab(a) === "Marked").length,
  };

  return (
    <div className="space-y-5">
      <div>
        <h1
          className="m-0 text-2xl font-extrabold tracking-tight text-[var(--color-text)] sm:text-3xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          My Assignments
        </h1>
        <p className="mb-0 mt-1 text-sm text-[var(--color-text-secondary)]">
          View, submit, and track assignments for your enrolled sections.
        </p>
      </div>

      {isMissingStudentRecord(available.error) && (
        <EmptyState preset="noSection" onAction={() => available.refetch()} />
      )}

      {available.isError && !isMissingStudentRecord(available.error) && (
        <ErrorNotice
          message={friendlyError(
            available.error,
            "We couldn't load your assignments. Please try again."
          )}
          onRetry={() => available.refetch()}
        />
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FilterTabs
          label="Filter assignments"
          value={statusFilter}
          onChange={setStatusFilter}
          items={[
            { value: "All", label: "All", count: counts.All },
            { value: "Open", label: "Open", count: counts.Open },
            { value: "Closed", label: "Closed", count: counts.Closed },
            { value: "Review", label: "Review", count: counts.Review },
            { value: "Marked", label: "Marked", count: counts.Marked },
          ]}
          className="self-start"
        />

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-semibold text-[var(--color-text-secondary)]">Subject:</span>
            <select
              value={subjectFilter}
              onChange={(event) => setSubjectFilter(event.target.value)}
              className="h-10 min-w-[150px] rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-card)] px-3 text-[13px] text-[var(--color-text)] outline-none focus:border-[var(--color-primary)]"
            >
              <option>All Subjects</option>
              {subjectOptions.map((subject) => <option key={subject}>{subject}</option>)}
            </select>
          </div>
          <div className="relative w-full sm:w-72">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
            <input
              type="text"
              value={assignmentQuery}
              onChange={(event) => setAssignmentQuery(event.target.value)}
              placeholder="Search assignments or subject"
              className="h-10 w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-card)] pl-9 pr-8 text-[13px] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] outline-none focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary-border)]"
            />
            {assignmentQuery && (
              <button type="button" onClick={() => setAssignmentQuery("")} aria-label="Clear search" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] hover:text-[var(--color-text)]">
                <X size={15} />
              </button>
            )}
          </div>
        </div>
      </div>

      {available.isLoading && <SkeletonRows count={3} height={84} />}

      {available.data?.length === 0 && (
        <EmptyState preset="studentAssignments" />
      )}
      {available.data?.length > 0 && filteredAssignments.length === 0 && (
        <EmptyState
          icon={NotebookPen}
          title="No assignments found"
          description="Try another filter or check back for newly published work."
        />
      )}

      {filteredAssignments.length > 0 && (
        <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-card)] shadow-[var(--shadow-sm)]">
          <table className="w-full min-w-[820px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-[12px] font-semibold text-[var(--color-text-muted)]">
                <th className="px-6 py-3.5">Assignment</th>
                <th className="px-4 py-3.5">Subject</th>
                <th className="px-4 py-3.5">Due Date</th>
                <th className="px-4 py-3.5">Open / Close</th>
                <th className="px-4 py-3.5 text-center">Marks</th>
                <th className="px-6 py-3.5 text-left">My Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)] text-[13.5px]">
              {filteredAssignments.map((assignment) => {
                const tab = getTab(assignment);
                const department = assignment.section_department?.trim();
                const subjectName = assignment.section_subject?.trim();
                const name = assignment.section_name?.trim();
                const subject = [department, subjectName, name].filter(Boolean).join(" · ") || "General";
                const closed = tab === "Closed";

                return (
                  <tr
                    key={assignment.id}
                    role="link"
                    tabIndex={0}
                    onClick={() => navigate(`/assignments/${assignment.id}`)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        navigate(`/assignments/${assignment.id}`);
                      }
                    }}
                    className="group cursor-pointer transition-colors hover:bg-[var(--color-surface-subtle)] focus-visible:bg-[var(--color-surface-subtle)] focus-visible:outline-none"
                  >
                    <td className="px-6 py-4">
                      <div className="flex min-w-[220px] items-center gap-3">
                        <FileText size={16} className="shrink-0 text-[var(--color-primary)]" />
                        <span className="truncate font-bold text-[var(--color-text)] group-hover:text-[var(--color-primary)]" style={{ fontFamily: "var(--font-display)" }}>
                          {assignment.title}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[var(--color-primary-border)] bg-[var(--color-primary-soft)] px-2.5 py-1.5 text-[12.5px] font-semibold text-[var(--color-primary)]">
                        <BookOpen size={13} />{subject}
                      </span>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-[12.5px] text-[var(--color-text-secondary)] tabular-nums">
                        <CalendarClock size={13} />{formatDate(assignment.due_at)}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <span className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12px] font-semibold ${closed ? "border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] text-[var(--color-danger)]" : "border border-[var(--color-success-border)] bg-[var(--color-success-soft)] text-[var(--color-success)]"}`}>
                        {closed ? <X size={13} /> : <CalendarClock size={13} />}
                        {closed ? "Closed" : "Open"}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-center font-semibold tabular-nums text-[var(--color-text)]">
                      {assignment.total_marks}
                    </td>
                    <td className="px-6 py-4">
                      {tab === "Review" && (
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-[12px] font-semibold text-orange-700">
                          <AlertTriangle size={13} />Under Review
                        </span>
                      )}
                      {tab === "Marked" && assignment.total_score != null && (
                        <span className="inline-flex whitespace-nowrap rounded-md border border-[var(--color-success-border)] bg-[var(--color-success-soft)] px-2.5 py-1.5 text-[12px] font-extrabold text-[var(--color-success)] tabular-nums">
                          {assignment.total_score} / {assignment.total_marks}
                          {assignment.state === "submitted" && " · Provisional"}
                        </span>
                      )}
                      {tab !== "Review" && (tab !== "Marked" || assignment.total_score == null) && (
                        <span className="text-[12.5px] text-[var(--color-text-muted)]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

const Assignments = () => {
  const { isTeacher } = useApp();
  return isTeacher ? <TeacherAssignments /> : <StudentAssignments />;
};

export default Assignments;
