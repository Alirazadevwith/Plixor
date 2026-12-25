import { useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Pencil,
  Rocket,
  BarChart3,
  TrendingUp,
  Archive,
  Plus,
  FileText,
} from "lucide-react";
import { useApp } from "../hooks/useApp";
import api from "../api/api";
import friendlyError from "../lib/errors";
import { formatDateTime } from "../lib/dates";
import ErrorNotice from "../components/ErrorNotice";
import { focusFirstInvalid } from "../components/FieldError";
import ExamBuilder from "../components/ExamBuilder";
import {
  Badge,
  Button,
  Card,
  EmptyState,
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
  const [publishError, setPublishError] = useState("");
  const [selectedExamId, setSelectedExamId] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newExam, setNewExam] = useState({
    title: "",
    subject: "",
    exam_type: "quiz",
    section_id: "",
    duration_minutes: 60,
    total_marks: 100,
    start_time: "",
    end_time: "",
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

  const { data: mySubmissions = [] } = useQuery({
    queryKey: ["my-submissions"],
    queryFn: async () => (await api.get("/submissions/my")).data,
    enabled: isStudent,
  });
  const handedInExamIds = new Set(
    mySubmissions
      .filter((submission) => submission.status !== "in_progress")
      .map((submission) => submission.exam_id)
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
        end_time: "",
        is_randomized: false,
      });
    },
    onError: (err) =>
      setCreateError(friendlyError(err, "This exam could not be created.")),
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
    end_time: useRef(null),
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
      setPublishError("");
      queryClient.invalidateQueries({ queryKey: ["exams"] });
    },
    onError: (err) =>
      setPublishError(friendlyError(err, "This exam could not be published.")),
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
    if (!newExam.end_time) {
      nextErrors.end_time = "Choose an end time.";
    } else if (
      newExam.start_time &&
      new Date(newExam.end_time) <= new Date(newExam.start_time)
    ) {
      nextErrors.end_time = "End time must be after the start time.";
    }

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
      end_time: new Date(newExam.end_time).toISOString(),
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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--color-text)] m-0"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Examinations
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1 mb-0">
            {isTeacher
              ? "Create, schedule, build questions, and publish exams."
              : "View your available and graded examinations."}
          </p>
        </div>
        {isTeacher && (
          <Button onClick={() => setShowCreateModal(true)}>
            <Plus size={16} />
            New exam
          </Button>
        )}
      </div>

      {publishError && (
        <ErrorNotice
          title="This exam can't be published yet"
          message={publishError}
          onDismiss={() => setPublishError("")}
        />
      )}

      {examsLoading ? (
        <SkeletonGrid count={3} height={290} />
      ) : exams.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {exams.map((exam) => {
            const s = exam.archived_at
              ? STATUS_MAP.archived
              : STATUS_MAP[exam.status] || STATUS_MAP.draft;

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
                      {exam.status === "draft" && (
                        <div className="grid grid-cols-2 gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedExamId(exam.id)}
                          >
                            <Pencil size={13} />
                            Questions
                          </Button>
                          <Button
                            variant="success"
                            size="sm"
                            loading={publishExamMutation.isPending}
                            onClick={() => publishExamMutation.mutate(exam.id)}
                          >
                            <Rocket size={13} />
                            Publish
                          </Button>
                        </div>
                      )}

                      {exam.status !== "draft" && (
                        <div className="grid grid-cols-2 gap-2">
                          <Link to={`/results/${exam.id}`}>
                            <Button variant="outline" size="sm" fullWidth>
                              <BarChart3 size={13} />
                              Submissions
                            </Button>
                          </Link>
                          <Link to={`/analytics/${exam.id}`}>
                            <Button variant="secondary" size="sm" fullWidth>
                              <TrendingUp size={13} />
                              Analytics
                            </Button>
                          </Link>
                        </div>
                      )}

                      {!exam.archived_at && (
                        <Button
                          variant="ghost"
                          size="sm"
                          fullWidth
                          loading={deleteExamMutation.isPending}
                          onClick={() => deleteExamMutation.mutate(exam.id)}
                          className="text-[var(--color-text-muted)] hover:text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]"
                        >
                          <Archive size={13} />
                          Archive
                        </Button>
                      )}
                    </>
                  )}

                  {isStudent && (
                    <>
                      {exam.status === "active" && !handedInExamIds.has(exam.id) && (
                        <Link to={`/exam/${exam.id}`}>
                          <Button fullWidth>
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
          icon={FileText}
          title="No examinations yet"
          description={
            isTeacher
              ? "Create your first exam to author questions, attach rubrics, and schedule sessions."
              : "No exams have been published to your sections yet."
          }
          actionLabel={isTeacher ? "New exam" : undefined}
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
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                onChange={(e) => updateExamField("section_id", e.target.value)}
              >
                <option value="">Select section</option>
                {sections.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.name}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Start time" error={fieldErrors.start_time}>
              <Input
                ref={examRefs.start_time}
                type="datetime-local"
                value={newExam.start_time}
                error={Boolean(fieldErrors.start_time)}
                onChange={(e) => updateExamField("start_time", e.target.value)}
              />
            </FormField>
            <FormField label="End time" error={fieldErrors.end_time}>
              <Input
                ref={examRefs.end_time}
                type="datetime-local"
                value={newExam.end_time}
                error={Boolean(fieldErrors.end_time)}
                onChange={(e) => updateExamField("end_time", e.target.value)}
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
