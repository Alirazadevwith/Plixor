import { useRef, useState } from "react";
import { useQueries, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Archive,
  Plus,
  FileText,
} from "lucide-react";
import { useApp } from "../hooks/useApp";
import api from "../api/api";
import friendlyError, { isMissingStudentRecord } from "../lib/errors";
import { formatDateTime } from "../lib/dates";
import { examEndTime, toLocalInput } from "../lib/schedule";
import ErrorNotice from "../components/ErrorNotice";
import { focusFirstInvalid } from "../components/FieldError";
import ExamBuilder from "../components/ExamBuilder";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FilterTabs,
  FormField,
  Input,
  Modal,
  Select,
  SkeletonGrid,
} from "../components/ui";

const STATUS_MAP = {
  draft: { tone: "warning", label: "Draft" },
  active: { tone: "primary", label: "Active" },
  completed: { tone: "success", label: "Completed" },
  evaluated: { tone: "success", label: "Evaluated" },
  archived: { tone: "neutral", label: "Archived" },
};

const Exams = () => {
  const queryClient = useQueryClient();
  const { isTeacher, isStudent } = useApp();
  const [publishError, setPublishError] = useState(null);
  const [selectedExamId, setSelectedExamId] = useState(null);
  const [examStatusFilter, setExamStatusFilter] = useState("all");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newExam, setNewExam] = useState({
    title: "",
    subject: "",
    exam_type: "quiz",
    section_id: "",
    duration_minutes: 60,
    total_marks: 100,
    start_time: "",
    is_randomized: false,
  });

  const { data: sections = [] } = useQuery({
    queryKey: ["sections"],
    queryFn: async () => {
      const res = await api.get("/sections");
      return res.data;
    },
    enabled: isTeacher,
  });

  const { data: exams = [], isLoading: examsLoading } = useQuery({
    queryKey: ["exams"],
    queryFn: async () => {
      const res = await api.get("/exams");
      return res.data;
    },
    refetchInterval: 15000,
  });

  const {
    data: mySubmissions = [],
    error: mySubmissionsError,
    refetch: refetchMySubmissions,
  } = useQuery({
    queryKey: ["my-submissions"],
    queryFn: async () => (await api.get("/submissions/my")).data,
    enabled: isStudent,
  });
  const handedInExamIds = new Set(
    mySubmissions
      .filter((submission) => submission.status !== "in_progress")
      .map((submission) => submission.exam_id)
  );

  const examStatusCounts = {
    all: exams.length,
    active: exams.filter((exam) => !exam.archived_at && exam.status === "active").length,
    draft: exams.filter((exam) => !exam.archived_at && exam.status === "draft").length,
    evaluated: exams.filter((exam) => !exam.archived_at && exam.status === "evaluated").length,
    archived: exams.filter((exam) => Boolean(exam.archived_at)).length,
  };

  const filteredExams = exams.filter((exam) => {
    if (examStatusFilter === "all") return true;
    if (examStatusFilter === "archived") return Boolean(exam.archived_at);
    return !exam.archived_at && exam.status === examStatusFilter;
  });

  const draftIds = isTeacher
    ? exams.filter((exam) => !exam.archived_at && exam.status === "draft").map((exam) => exam.id)
    : [];
  const readinessQueries = useQueries({
    queries: draftIds.map((id) => ({
      queryKey: ["exam-questions", id, "readiness"],
      queryFn: async () => (await api.get(`/exams/${id}/readiness`)).data,
    })),
  });
  const readinessById = Object.fromEntries(
    draftIds.map((id, index) => [id, readinessQueries[index]?.data])
  );

  const createExamMutation = useMutation({
    mutationFn: async (exam) => {
      const res = await api.post("/exams", exam);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["exams"] });
      setShowCreateModal(false);
      setCreateError("");
      setFieldErrors({});
      setNewExam({
        title: "",
        subject: "",
        exam_type: "quiz",
        section_id: "",
        duration_minutes: 60,
        total_marks: 100,
        start_time: "",
        is_randomized: false,
      });
    },
    onError: (err) =>
      setCreateError(friendlyError(err, "We couldn't create the exam. Please try again.")),
  });

  const [createError, setCreateError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const examRefs = {
    title: useRef(null),
    subject: useRef(null),
    section_id: useRef(null),
    duration_minutes: useRef(null),
    total_marks: useRef(null),
    start_time: useRef(null),
  };

  const updateExamField = (name, value) => {
    setNewExam((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const deleteExamMutation = useMutation({
    mutationFn: async (id) => {
      await api.delete(`/exams/${id}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["exams"] }),
  });

  const publishExamMutation = useMutation({
    mutationFn: async (id) => {
      const res = await api.post(`/exams/${id}/publish`);
      return res.data;
    },
    onSuccess: () => {
      setPublishError(null);
      queryClient.invalidateQueries({ queryKey: ["exams"] });
    },
    onError: (err, id) => {
      setPublishError({
        id,
        message: friendlyError(err, "We couldn't publish the exam. Please try again."),
      });
      queryClient.invalidateQueries({ queryKey: ["exam-questions", id] });
    },
  });

  const handleCreateExam = (e) => {
    e.preventDefault();
    setCreateError("");
    const nextErrors = {};
    if (!newExam.title.trim()) nextErrors.title = "Enter an exam title.";
    if (!newExam.subject.trim()) nextErrors.subject = "Enter a subject.";
    if (!newExam.section_id) nextErrors.section_id = "Choose a section.";
    if (!newExam.duration_minutes || parseInt(newExam.duration_minutes) < 1) {
      nextErrors.duration_minutes = "Duration must be at least 1 minute.";
    }
    if (!newExam.total_marks || parseFloat(newExam.total_marks) < 1) {
      nextErrors.total_marks = "Total marks must be at least 1.";
    }
    if (!newExam.start_time) nextErrors.start_time = "Choose a start time.";

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      focusFirstInvalid(nextErrors, examRefs);
      return;
    }

    setFieldErrors({});
    createExamMutation.mutate({
      ...newExam,
      title: newExam.title.trim(),
      subject: newExam.subject.trim(),
      duration_minutes: parseInt(newExam.duration_minutes),
      total_marks: parseFloat(newExam.total_marks),
      start_time: new Date(newExam.start_time).toISOString(),
      end_time: examEndTime(newExam.start_time, newExam.duration_minutes).toISOString(),
    });
  };

  if (selectedExamId) {
    const exam = exams.find((e) => e.id === selectedExamId);
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSelectedExamId(null)}
          >
            <ArrowLeft size={15} />
            Back to exams
          </Button>
          {exam && (
            <div className="flex items-center gap-2">
              <span
                className="text-sm font-bold text-[var(--color-text)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {exam.title}
              </span>
              <Badge tone="warning">Draft</Badge>
            </div>
          )}
        </div>
        <ExamBuilder exam={exam} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1
            className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-text)] m-0"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Examinations
          </h1>
          <p className="hidden text-sm text-[var(--color-text-secondary)] mt-1 mb-0 sm:block">
            {isTeacher
              ? "Create, schedule, build questions, and publish exams."
              : "View your available and graded examinations."}
          </p>
        </div>
        {isTeacher && (
          <Button
            size="sm"
            aria-label="New exam"
            title="New exam"
            className="btn-fx-static -mr-3 h-11 w-11 shrink-0 rounded-l-full rounded-r-none p-0 sm:-mr-6 lg:-mr-8"
            onClick={() => setShowCreateModal(true)}
          >
            <Plus size={18} />
          </Button>
        )}
      </div>

      <FilterTabs
        label="Filter examinations"
        value={examStatusFilter}
        onChange={setExamStatusFilter}
        items={
          isStudent
            ? [
                { value: "all", label: "All", count: examStatusCounts.all },
                { value: "active", label: "Active", count: examStatusCounts.active },
                { value: "evaluated", label: "Evaluated", count: examStatusCounts.evaluated },
              ]
            : [
                { value: "all", label: "All", count: examStatusCounts.all },
                { value: "active", label: "Active", count: examStatusCounts.active },
                { value: "draft", label: "Draft", count: examStatusCounts.draft },
                { value: "evaluated", label: "Evaluated", count: examStatusCounts.evaluated },
                { value: "archived", label: "Archived", count: examStatusCounts.archived },
              ]
        }
        className="self-start"
      />

      {examsLoading ? (
        <SkeletonGrid count={3} height={290} />
      ) : isStudent && isMissingStudentRecord(mySubmissionsError) ? (
        <EmptyState preset="noSection" onAction={() => refetchMySubmissions()} />
      ) : filteredExams.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-5 lg:grid-cols-3">
          {filteredExams.map((exam) => {
            const s = exam.archived_at
              ? STATUS_MAP.archived
              : STATUS_MAP[exam.status] || STATUS_MAP.draft;
            const problems = readinessById[exam.id]?.problems || [];
            const problemMessages = [...new Set(problems.map((problem) => problem.message))];

            return (
              <Card
                key={exam.id}
                interactive
                className="flex flex-col justify-between gap-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <Badge tone={s.tone}>{s.label}</Badge>
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                      {exam.exam_type}
                    </span>
                  </div>
                  <h3
                    className="text-lg font-bold text-[var(--color-text)] m-0 leading-snug"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {exam.title}
                  </h3>
                  <p className="text-sm text-[var(--color-text-muted)] mt-1 mb-0">
                    {exam.subject}
                  </p>

                  <div className="grid grid-cols-2 gap-3.5 border-t border-[var(--color-border)] pt-4 mt-4">
                    <div>
                      <div className="text-[11px] font-semibold uppercase text-[var(--color-text-muted)]">
                        Duration
                      </div>
                      <div className="text-sm font-bold text-[var(--color-text)] tabular-nums mt-0.5">
                        {exam.duration_minutes} min
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold uppercase text-[var(--color-text-muted)]">
                        Marks
                      </div>
                      <div className="text-sm font-bold text-[var(--color-text)] tabular-nums mt-0.5">
                        {exam.total_marks}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold uppercase text-[var(--color-text-muted)]">
                        Starts
                      </div>
                      <div className="text-xs font-semibold text-[var(--color-text-secondary)] tabular-nums mt-0.5">
                        {formatDateTime(exam.start_time)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold uppercase text-[var(--color-text-muted)]">
                        Ends
                      </div>
                      <div className="text-xs font-semibold text-[var(--color-text-secondary)] tabular-nums mt-0.5">
                        {formatDateTime(exam.end_time)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  {isTeacher && (
                    <>
                      {exam.status === "draft" && !exam.archived_at && problems.length > 0 && (
                        <div
                          id={`publish-help-${exam.id}`}
                          className="rounded-[var(--radius-sm)] border border-[var(--color-warning)] bg-[var(--color-warning-soft)] px-3 py-2 text-xs text-[var(--color-text)]"
                        >
                          <div className="font-semibold">Before you can publish:</div>
                          <ul className="mt-1 mb-0 list-disc pl-4 space-y-0.5">
                            {problemMessages.map((message) => (
                              <li key={message}>{message}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {publishError?.id === exam.id && problems.length === 0 && (
                        <div role="alert" className="text-xs text-[var(--color-danger)] leading-snug">
                          {publishError.message}
                        </div>
                      )}

                      {exam.status === "draft" && (
                        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedExamId(exam.id)}
                            className="btn-fx-static border-[var(--color-border-strong)] bg-[var(--color-card)] text-[var(--color-primary)] hover:bg-[var(--color-primary-soft)]"
                          >
                            Questions
                          </Button>
                          <Button
                            variant="primary"
                            size="sm"
                            loading={
                              publishExamMutation.isPending &&
                              publishExamMutation.variables === exam.id
                            }
                            disabled={problems.length > 0}
                            aria-describedby={
                              problems.length > 0 ? `publish-help-${exam.id}` : undefined
                            }
                            onClick={() => publishExamMutation.mutate(exam.id)}
                            className="btn-fx-static"
                          >
                            Publish
                          </Button>
                          <Button
                            variant="secondary"
                            size="icon"
                            className="btn-fx-static h-8 w-8 rounded-[var(--radius-sm)] border-[var(--color-border-strong)] text-[var(--color-text-secondary)] hover:text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]"
                            aria-label={`Archive ${exam.title}`}
                            title="Archive"
                            loading={deleteExamMutation.isPending && deleteExamMutation.variables === exam.id}
                            onClick={() => deleteExamMutation.mutate(exam.id)}
                          >
                            <Archive size={14} />
                          </Button>
                        </div>
                      )}

                      {exam.status !== "draft" && (
                        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2">
                          <Link to={`/results/${exam.id}`}>
                            <Button
                              variant="outline"
                              size="sm"
                              fullWidth
                              className="btn-fx-static"
                            >
                              Submissions
                            </Button>
                          </Link>
                          <Link to={`/analytics/${exam.id}`}>
                            <Button
                              variant="secondary"
                              size="sm"
                              fullWidth
                              className="btn-fx-static"
                            >
                              Analytics
                            </Button>
                          </Link>
                          {!exam.archived_at && (
                            <Button
                              variant="secondary"
                              size="icon"
                              className="btn-fx-static h-8 w-8 rounded-[var(--radius-sm)] border-[var(--color-border-strong)] text-[var(--color-text-secondary)] hover:text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]"
                              aria-label={`Archive ${exam.title}`}
                              title="Archive"
                              loading={deleteExamMutation.isPending && deleteExamMutation.variables === exam.id}
                              onClick={() => deleteExamMutation.mutate(exam.id)}
                            >
                              <Archive size={14} />
                            </Button>
                          )}
                        </div>
                      )}
                    </>
                  )}

                  {isStudent && (
                    <>
                      {exam.status === "active" && !handedInExamIds.has(exam.id) && (
                        <Link to={`/exam/${exam.id}`}>
                          <Button size="sm" fullWidth className="btn-fx-static">
                            {new Date(exam.start_time).getTime() > Date.now()
                              ? "Join lobby"
                              : "Start exam"}
                          </Button>
                        </Link>
                      )}
                      {(exam.status === "completed" ||
                        exam.status === "evaluated" ||
                        handedInExamIds.has(exam.id)) && (
                        <Link to={`/results/${exam.id}`}>
                          <Button variant="outline" fullWidth>
                            View results
                          </Button>
                        </Link>
                      )}
                    </>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <EmptyState
          preset={isTeacher ? "teacherExams" : "studentExams"}
          {...(examStatusFilter !== "all" && {
            title: `No ${examStatusFilter} examinations`,
          })}
          onAction={isTeacher ? () => setShowCreateModal(true) : undefined}
        />
      )}

      <Modal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Create Examination"
        subtitle="Configure schedule, duration, and target section."
        size="lg"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setShowCreateModal(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="create-exam-form"
              loading={createExamMutation.isPending}
            >
              {createExamMutation.isPending ? "Creating..." : "Create exam"}
            </Button>
          </>
        }
      >
        <form
          id="create-exam-form"
          onSubmit={handleCreateExam}
          noValidate
          className="space-y-3"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Title" error={fieldErrors.title}>
              <Input
                ref={examRefs.title}
                type="text"
                value={newExam.title}
                error={Boolean(fieldErrors.title)}
                onChange={(e) => updateExamField("title", e.target.value)}
                placeholder="Midterm Exam"
              />
            </FormField>
            <FormField label="Subject" error={fieldErrors.subject}>
              <Input
                ref={examRefs.subject}
                type="text"
                value={newExam.subject}
                error={Boolean(fieldErrors.subject)}
                onChange={(e) => updateExamField("subject", e.target.value)}
                placeholder="Database Systems"
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Exam type">
              <Select
                value={newExam.exam_type}
                onChange={(e) => updateExamField("exam_type", e.target.value)}
              >
                <option value="quiz">Quiz</option>
                <option value="mid">Midterm</option>
                <option value="final">Final Exam</option>
              </Select>
            </FormField>
            <FormField label="Section" error={fieldErrors.section_id}>
              <Select
                ref={examRefs.section_id}
                value={newExam.section_id}
                error={Boolean(fieldErrors.section_id)}
                onChange={(e) => {
                  const sectionId = e.target.value;
                  const selectedSection = sections.find((section) => section.id === sectionId);
                  setNewExam((prev) => ({
                    ...prev,
                    section_id: sectionId,
                    subject: selectedSection?.subject || prev.subject,
                  }));
                  if (fieldErrors.section_id || fieldErrors.subject) {
                    setFieldErrors((prev) => {
                      const next = { ...prev };
                      delete next.section_id;
                      delete next.subject;
                      return next;
                    });
                  }
                }}
              >
                <option value="">Select section</option>
                {sections.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.name}{sec.subject ? ` — ${sec.subject}` : ""}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField
              label="Duration (minutes)"
              error={fieldErrors.duration_minutes}
            >
              <Input
                ref={examRefs.duration_minutes}
                type="number"
                min="1"
                value={newExam.duration_minutes}
                error={Boolean(fieldErrors.duration_minutes)}
                onChange={(e) =>
                  updateExamField("duration_minutes", e.target.value)
                }
              />
            </FormField>
            <FormField label="Total marks" error={fieldErrors.total_marks}>
              <Input
                ref={examRefs.total_marks}
                type="number"
                min="1"
                value={newExam.total_marks}
                error={Boolean(fieldErrors.total_marks)}
                onChange={(e) => updateExamField("total_marks", e.target.value)}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Start time" error={fieldErrors.start_time}>
              <Input
                ref={examRefs.start_time}
                type="datetime-local"
                value={newExam.start_time}
                error={Boolean(fieldErrors.start_time)}
                onChange={(e) => updateExamField("start_time", e.target.value)}
              />
            </FormField>
            <FormField
              label="End time"
              hint="Set automatically to start time + duration."
            >
              <Input
                type="datetime-local"
                value={toLocalInput(examEndTime(newExam.start_time, newExam.duration_minutes))}
                readOnly
                tabIndex={-1}
                aria-label="End time"
                className="cursor-not-allowed opacity-70"
              />
            </FormField>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-[var(--color-text-secondary)] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={newExam.is_randomized}
              onChange={(e) =>
                updateExamField("is_randomized", e.target.checked)
              }
              className="w-4 h-4 accent-[var(--color-primary)] rounded cursor-pointer"
            />
            Randomize question order for each student
          </label>

          {createError && (
            <ErrorNotice
              message={createError}
              compact
              onDismiss={() => setCreateError("")}
            />
          )}
        </form>
      </Modal>
    </div>
  );
};

export default Exams;
