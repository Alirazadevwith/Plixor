import { useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ClipboardList,
  Trash2,
  CheckCircle2,
  Circle,
  Plus,
  ChevronDown,
} from "lucide-react";
import api from "../api/api";
import friendlyError from "../lib/errors";
import ErrorNotice from "./ErrorNotice";
import { focusFirstInvalid } from "./FieldError";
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
} from "./ui";

const DIFFICULTY_META = {
  easy: { label: "Easy", tone: "success" },
  medium: { label: "Medium", tone: "warning" },
  hard: { label: "Hard", tone: "danger" },
};

const BLOOM_META = {
  remember: { label: "Remember", tone: "neutral" },
  understand: { label: "Understand", tone: "info" },
  apply: { label: "Apply", tone: "primary" },
  analyze: { label: "Analyze", tone: "warning" },
  evaluate: { label: "Evaluate", tone: "danger" },
  create: { label: "Create", tone: "success" },
};

const ExamBuilder = ({ exam }) => {
  const queryClient = useQueryClient();
  const [showAiGenerate, setShowAiGenerate] = useState(false);
  const [expandedQ, setExpandedQ] = useState(null);
  const [editingQuestionId, setEditingQuestionId] = useState(null);
  const [editDraft, setEditDraft] = useState(null);

  const [aiConfig, setAiConfig] = useState({
    topic: "",
    difficulty: "medium",
    bloom_level: "apply",
    num_questions: 3,
    marks: 10,
    question_type: "mcq",
  });

  const [newQuestion, setNewQuestion] = useState({
    question_type: "mcq",
    question_text: "",
    model_answer: "",
    marks: 10,
    difficulty: "medium",
    bloom_level: "remember",
    order_index: 1,
    options: [
      { option_text: "", is_correct: false, option_order: 1 },
      { option_text: "", is_correct: false, option_order: 2 },
      { option_text: "", is_correct: false, option_order: 3 },
      { option_text: "", is_correct: false, option_order: 4 },
    ],
  });

  const { data: questions = [], isLoading: questionsLoading } = useQuery({
    queryKey: ["exam-questions", exam.id],
    queryFn: async () => {
      const res = await api.get(`/exams/${exam.id}/questions`);
      return res.data;
    },
  });

  const { data: readiness } = useQuery({
    queryKey: ["exam-questions", exam.id, "readiness"],
    queryFn: async () => (await api.get(`/exams/${exam.id}/readiness`)).data,
  });
  const problems = readiness?.problems || [];
  const examProblems = questions.length > 0 ? problems.filter((p) => !p.question_id) : [];
  const problemsFor = (questionId) => problems.filter((p) => p.question_id === questionId);

  const addQuestionMutation = useMutation({
    mutationFn: async (q) => {
      const res = await api.post(`/exams/${exam.id}/questions`, q);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["exam-questions", exam.id] });
      setNewQuestion({
        question_type: "mcq",
        question_text: "",
        model_answer: "",
        marks: 10,
        difficulty: "medium",
        bloom_level: "remember",
        order_index: questions.length + 2,
        options: [
          { option_text: "", is_correct: false, option_order: 1 },
          { option_text: "", is_correct: false, option_order: 2 },
          { option_text: "", is_correct: false, option_order: 3 },
          { option_text: "", is_correct: false, option_order: 4 },
        ],
      });
    },
  });

  const [aiError, setAiError] = useState("");
  const [aiFieldErrors, setAiFieldErrors] = useState({});
  const aiRefs = {
    topic: useRef(null),
    num_questions: useRef(null),
    marks: useRef(null),
  };

  const [manualError, setManualError] = useState("");
  const [manualFieldErrors, setManualFieldErrors] = useState({});
  const manualRefs = {
    question_text: useRef(null),
    options: useRef(null),
    model_answer: useRef(null),
    marks: useRef(null),
    order_index: useRef(null),
  };

  const [questionActionError, setQuestionActionError] = useState("");

  const deleteQuestionMutation = useMutation({
    mutationFn: async (qid) => {
      await api.delete(`/exams/${exam.id}/questions/${qid}`);
    },
    onSuccess: () => {
      setQuestionActionError("");
      queryClient.invalidateQueries({ queryKey: ["exam-questions", exam.id] });
    },
    onError: (err) =>
      setQuestionActionError(friendlyError(err, "We couldn't delete the question. Please try again.")),
  });

  const editQuestionMutation = useMutation({
    mutationFn: async ({ questionId, draft }) => {
      const res = await api.patch(
        `/exams/${exam.id}/questions/${questionId}`,
        draft
      );
      return res.data;
    },
    onSuccess: () => {
      setQuestionActionError("");
      setEditingQuestionId(null);
      setEditDraft(null);
      queryClient.invalidateQueries({ queryKey: ["exam-questions", exam.id] });
    },
    onError: (err) =>
      setQuestionActionError(friendlyError(err, "Question could not be updated.")),
  });

  const generateAiQuestionsMutation = useMutation({
    mutationFn: async (config) => {
      const res = await api.post(`/exams/${exam.id}/questions/generate-ai`, config);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["exam-questions", exam.id] });
      setAiError("");
      setAiFieldErrors({});
      setShowAiGenerate(false);
    },
    onError: (err) =>
      setAiError(friendlyError(err, "We couldn't create the questions. Please try again.")),
  });

  const generateRubricMutation = useMutation({
    mutationFn: async (qid) => {
      const res = await api.post(
        `/exams/${exam.id}/questions/${qid}/generate-rubric`
      );
      return res.data;
    },
    onSuccess: () => {
      setQuestionActionError("");
      queryClient.invalidateQueries({ queryKey: ["exam-questions", exam.id] });
    },
    onError: (err) =>
      setQuestionActionError(friendlyError(err, "We couldn't create the rubric. Please try again.")),
  });

  const handleManualAdd = (e) => {
    e.preventDefault();
    setManualError("");
    const nextErrors = {};
    if (!newQuestion.question_text.trim()) {
      nextErrors.question_text = "Enter the question text.";
    }
    if (newQuestion.question_type === "mcq") {
      const filled = newQuestion.options.filter((o) => o.option_text.trim() !== "");
      if (filled.length < 2) {
        nextErrors.options = "Enter at least 2 options.";
      } else if (!filled.some((o) => o.is_correct)) {
        nextErrors.options = "Select the correct option.";
      }
    } else if (!newQuestion.model_answer.trim()) {
      nextErrors.model_answer = "Enter a model answer.";
    }
    if (!newQuestion.marks || parseFloat(newQuestion.marks) < 1) {
      nextErrors.marks = "Enter at least 1 mark.";
    }
    if (!newQuestion.order_index || parseInt(newQuestion.order_index) < 1) {
      nextErrors.order_index = "Order must be at least 1.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setManualFieldErrors(nextErrors);
      focusFirstInvalid(nextErrors, manualRefs);
      return;
    }

    setManualFieldErrors({});
    addQuestionMutation.mutate(
      {
        ...newQuestion,
        question_text: newQuestion.question_text.trim(),
        marks: parseFloat(newQuestion.marks),
        order_index: parseInt(newQuestion.order_index),
        options:
          newQuestion.question_type === "mcq"
            ? newQuestion.options.filter((o) => o.option_text.trim() !== "")
            : null,
        model_answer:
          newQuestion.question_type === "subjective"
            ? newQuestion.model_answer.trim()
            : null,
      },
      {
        onError: (err) =>
          setManualError(friendlyError(err, "We couldn't add the question. Please try again.")),
      }
    );
  };

  const handleAiGenerateSubmit = (e) => {
    e.preventDefault();
    setAiError("");
    const nextErrors = {};
    if (!aiConfig.topic.trim()) nextErrors.topic = "Enter a topic.";
    const count = parseInt(aiConfig.num_questions);
    if (!count || count < 1 || count > 10) {
      nextErrors.num_questions = "Choose between 1 and 10 questions.";
    }
    if (!aiConfig.marks || parseFloat(aiConfig.marks) < 1) {
      nextErrors.marks = "Enter at least 1 mark.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setAiFieldErrors(nextErrors);
      focusFirstInvalid(nextErrors, aiRefs);
      return;
    }

    setAiFieldErrors({});
    generateAiQuestionsMutation.mutate({
      ...aiConfig,
      topic: aiConfig.topic.trim(),
      num_questions: count,
      marks: parseFloat(aiConfig.marks),
    });
  };

  const totalMarks = questions.reduce(
    (sum, question) => sum + (Number(question.marks) || 0),
    0
  );

  const startQuestionEdit = (question) => {
    setExpandedQ(question.id);
    setEditingQuestionId(question.id);
    setEditDraft({
      question_text: question.question_text,
      model_answer: question.model_answer || "",
      marks: question.marks,
      rubrics: (question.rubrics || []).map((rubric) => ({
        id: rubric.id,
        criterion_name: rubric.criterion_name,
        description: rubric.description,
        keywords: rubric.keywords,
        marks: rubric.marks,
      })),
    });
    setQuestionActionError("");
  };

  return (
    <div className="plixor-builder-grid">
      <div className="flex flex-col gap-4 min-w-0">
        <Card padding="sm" className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div
              className="text-base font-bold text-[var(--color-text)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Question Bank
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-xs tabular-nums">
              <span className="text-[var(--color-text-muted)]">
                {questions.length} question{questions.length !== 1 ? "s" : ""}
              </span>
              <span className="text-[var(--color-text-secondary)]">
                Total pts:{" "}
                <strong className="font-bold text-[var(--color-text)]">
                  {totalMarks}
                </strong>{" "}
                of {exam.total_marks}
              </span>
            </div>
            {examProblems.map((problem) => (
              <div
                key={problem.message}
                role="status"
                className="mt-1.5 text-xs text-[var(--color-danger)] leading-snug"
              >
                {problem.message} Change the question marks so they match.
              </div>
            ))}
          </div>
          <Button
            variant={showAiGenerate ? "primary" : "outline"}
            size="sm"
            onClick={() => setShowAiGenerate((prev) => !prev)}
            className="btn-fx-subtle"
          >
            Smart Generate
          </Button>
        </Card>

        {showAiGenerate && (
          <Card className="border-[var(--color-primary-border)] animate-fade-in">
            <div className="mb-4">
              <h3
                className="text-sm font-bold text-[var(--color-text)] m-0"
                style={{ fontFamily: "var(--font-display)" }}
              >
                AI Question Generation
              </h3>
            </div>
            <form onSubmit={handleAiGenerateSubmit} noValidate className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                <FormField
                  label="Question type"
                >
                  <Select
                    aria-label="Question type to generate"
                    value={aiConfig.question_type}
                    onChange={(e) =>
                      setAiConfig({ ...aiConfig, question_type: e.target.value })
                    }
                  >
                    <option value="mcq">MCQ</option>
                    <option value="subjective">Subjective</option>
                  </Select>
                </FormField>
                <FormField label="Topic" error={aiFieldErrors.topic}>
                  <Input
                    ref={aiRefs.topic}
                    error={Boolean(aiFieldErrors.topic)}
                    type="text"
                    placeholder="e.g. Normalization"
                    value={aiConfig.topic}
                    onChange={(e) => {
                      setAiConfig({ ...aiConfig, topic: e.target.value });
                      if (aiFieldErrors.topic) {
                        setAiFieldErrors((p) => ({ ...p, topic: undefined }));
                      }
                    }}
                  />
                </FormField>
                <FormField
                  label="Number of questions"
                  error={aiFieldErrors.num_questions}
                >
                  <Input
                    ref={aiRefs.num_questions}
                    error={Boolean(aiFieldErrors.num_questions)}
                    type="number"
                    min="1"
                    max="10"
                    value={aiConfig.num_questions}
                    onChange={(e) => {
                      setAiConfig({ ...aiConfig, num_questions: e.target.value });
                      if (aiFieldErrors.num_questions) {
                        setAiFieldErrors((p) => ({ ...p, num_questions: undefined }));
                      }
                    }}
                  />
                </FormField>
                <FormField label="Difficulty">
                  <Select
                    value={aiConfig.difficulty}
                    onChange={(e) =>
                      setAiConfig({ ...aiConfig, difficulty: e.target.value })
                    }
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </Select>
                </FormField>
                <FormField label="Bloom's level">
                  <Select
                    value={aiConfig.bloom_level}
                    onChange={(e) =>
                      setAiConfig({ ...aiConfig, bloom_level: e.target.value })
                    }
                  >
                    {Object.entries(BLOOM_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField label="Marks / Q" error={aiFieldErrors.marks}>
                  <Input
                    ref={aiRefs.marks}
                    error={Boolean(aiFieldErrors.marks)}
                    type="number"
                    min="1"
                    value={aiConfig.marks}
                    onChange={(e) => {
                      setAiConfig({ ...aiConfig, marks: e.target.value });
                      if (aiFieldErrors.marks) {
                        setAiFieldErrors((p) => ({ ...p, marks: undefined }));
                      }
                    }}
                  />
                </FormField>
              </div>
              {aiError && (
                <ErrorNotice
                  message={aiError}
                  compact
                  onDismiss={() => setAiError("")}
                />
              )}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[var(--color-text-muted)] m-0">
                  {aiConfig.question_type === "subjective"
                    ? "Each question gets a model answer and a grading rubric."
                    : "Each question gets four options with one correct answer."}
                </p>
                <Button
                  type="submit"
                  size="sm"
                  className="btn-fx-subtle ml-auto"
                  loading={generateAiQuestionsMutation.isPending}
                >
                  {generateAiQuestionsMutation.isPending
                    ? "Generating..."
                    : "Generate questions"}
                </Button>
              </div>
            </form>
          </Card>
        )}

        {questionActionError && (
          <ErrorNotice
            message={questionActionError}
            compact
            onDismiss={() => setQuestionActionError("")}
          />
        )}

        {questionsLoading ? (
          <SkeletonRows count={3} height={68} />
        ) : questions.length === 0 ? (
          <EmptyState preset="questions" />
        ) : (
          <div className="flex flex-col gap-3">
            {questions.map((q, idx) => {
              const diff = DIFFICULTY_META[q.difficulty] || DIFFICULTY_META.medium;
              const bloom = BLOOM_META[q.bloom_level] || BLOOM_META.remember;
              const isExpanded = expandedQ === q.id;
              const isEditing = editingQuestionId === q.id;

              return (
                <Card
                  key={q.id}
                  padding="none"
                  className={isExpanded ? "border-[var(--color-primary)]" : ""}
                >
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setExpandedQ(isExpanded ? null : q.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setExpandedQ(isExpanded ? null : q.id);
                      }
                    }}
                    className="flex items-center gap-3 px-4 py-3.5 cursor-pointer hover:bg-[var(--color-surface-subtle)] transition-colors rounded-[var(--radius-lg)]"
                  >
                    <div className="w-8 h-8 rounded-[var(--radius-sm)] shrink-0 bg-[var(--color-primary-soft)] text-[var(--color-primary)] flex items-center justify-center text-xs font-bold tabular-nums">
                      {String(idx + 1).padStart(2, "0")}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-[var(--color-text)] truncate">
                        {q.question_text}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
                        <span className="text-[var(--color-text-secondary)]">
                          {q.question_type === "mcq" ? "MCQ" : "Subjective"}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{diff.label}</span>
                        <span aria-hidden="true">·</span>
                        <span>{bloom.label}</span>
                      </div>
                      {problemsFor(q.id).map((problem) => (
                        <div
                          key={problem.message}
                          className="mt-1.5 text-xs text-[var(--color-danger)] leading-snug"
                        >
                          {problem.message}
                        </div>
                      ))}
                    </div>

                    <Badge tone="primary" className="tabular-nums shrink-0">
                      {q.marks} pts
                    </Badge>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isEditing) {
                            setEditingQuestionId(null);
                            setEditDraft(null);
                          } else {
                            startQuestionEdit(q);
                          }
                        }}
                      >
                        {isEditing ? "Cancel" : "Edit"}
                      </Button>
                      {q.question_type === "subjective" && (
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={
                            generateRubricMutation.isPending &&
                            generateRubricMutation.variables === q.id
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            generateRubricMutation.mutate(q.id);
                          }}
                        >
                          <span>Rubric</span>
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={deleteQuestionMutation.isPending}
                        aria-label="Delete question"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteQuestionMutation.mutate(q.id);
                        }}
                        className="text-[var(--color-text-muted)] hover:text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]"
                      >
                        <Trash2 size={15} />
                      </Button>
                      <ChevronDown
                        size={16}
                        className={`text-[var(--color-text-muted)] transition-transform ${isExpanded ? "rotate-180" : ""}`}
                      />
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-[var(--color-border)] px-4 sm:px-5 py-4 space-y-4">
                      {isEditing && editDraft ? (
                        <div className="space-y-3">
                          <FormField label="Question text">
                            <Textarea
                              rows={2}
                              value={editDraft.question_text}
                              onChange={(e) =>
                                setEditDraft({
                                  ...editDraft,
                                  question_text: e.target.value,
                                })
                              }
                            />
                          </FormField>
                          {q.question_type === "subjective" && (
                            <FormField label="Model answer">
                              <Textarea
                                rows={2}
                                value={editDraft.model_answer}
                                onChange={(e) =>
                                  setEditDraft({
                                    ...editDraft,
                                    model_answer: e.target.value,
                                  })
                                }
                              />
                            </FormField>
                          )}
                          <FormField label="Question points">
                            <Input
                              type="number"
                              min="1"
                              step="any"
                              value={editDraft.marks}
                              onChange={(e) =>
                                setEditDraft({
                                  ...editDraft,
                                  marks: e.target.value,
                                })
                              }
                            />
                          </FormField>
                          {q.question_type === "subjective" &&
                            editDraft.rubrics.length > 0 && (
                              <div className="space-y-3">
                                <div className="text-xs font-semibold text-[var(--color-text-muted)] uppercase tracking-wider">
                                  Grading rubric
                                </div>
                                {editDraft.rubrics.map((rubric, rubricIndex) => (
                                  <div
                                    key={rubric.id}
                                    className="space-y-2 rounded-[var(--radius-sm)] border border-[var(--color-border)] p-3"
                                  >
                                    <FormField label="Criterion">
                                      <Input
                                        value={rubric.criterion_name}
                                        onChange={(e) => {
                                          const rubrics = [...editDraft.rubrics];
                                          rubrics[rubricIndex] = {
                                            ...rubric,
                                            criterion_name: e.target.value,
                                          };
                                          setEditDraft({ ...editDraft, rubrics });
                                        }}
                                      />
                                    </FormField>
                                    <FormField label="Description">
                                      <Textarea
                                        rows={2}
                                        value={rubric.description}
                                        onChange={(e) => {
                                          const rubrics = [...editDraft.rubrics];
                                          rubrics[rubricIndex] = {
                                            ...rubric,
                                            description: e.target.value,
                                          };
                                          setEditDraft({ ...editDraft, rubrics });
                                        }}
                                      />
                                    </FormField>
                                    <div className="grid grid-cols-2 gap-3">
                                      <FormField label="Keywords">
                                        <Input
                                          value={rubric.keywords}
                                          onChange={(e) => {
                                            const rubrics = [...editDraft.rubrics];
                                            rubrics[rubricIndex] = {
                                              ...rubric,
                                              keywords: e.target.value,
                                            };
                                            setEditDraft({ ...editDraft, rubrics });
                                          }}
                                        />
                                      </FormField>
                                      <FormField label="Criterion points">
                                        <Input
                                          type="number"
                                          min="0.1"
                                          step="any"
                                          value={rubric.marks}
                                          onChange={(e) => {
                                            const rubrics = [...editDraft.rubrics];
                                            rubrics[rubricIndex] = {
                                              ...rubric,
                                              marks: e.target.value,
                                            };
                                            setEditDraft({ ...editDraft, rubrics });
                                          }}
                                        />
                                      </FormField>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          <div className="flex justify-end">
                            <Button
                              size="sm"
                              loading={editQuestionMutation.isPending}
                              onClick={() =>
                                editQuestionMutation.mutate({
                                  questionId: q.id,
                                  draft: {
                                    ...editDraft,
                                    question_text: editDraft.question_text.trim(),
                                    marks: Number(editDraft.marks),
                                    model_answer: editDraft.model_answer.trim() || null,
                                    rubrics: editDraft.rubrics.map((rubric) => ({
                                      ...rubric,
                                      criterion_name: rubric.criterion_name.trim(),
                                      description: rubric.description.trim(),
                                      keywords: rubric.keywords.trim(),
                                      marks: Number(rubric.marks),
                                    })),
                                  },
                                })
                              }
                            >
                              Save changes
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed m-0">
                          {q.question_text}
                        </p>
                      )}

                      {!isEditing && q.question_type === "mcq" && q.options && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.options.map((opt) => (
                            <div
                              key={opt.id}
                              className={`flex items-center gap-2.5 px-3 py-2 rounded-[var(--radius-sm)] border text-xs sm:text-sm ${
                                opt.is_correct
                                  ? "bg-[var(--color-success-soft)] border-[var(--color-success-border)] text-[var(--color-success)] font-medium"
                                  : "bg-[var(--color-surface-subtle)] border-[var(--color-border)] text-[var(--color-text-secondary)]"
                              }`}
                            >
                              {opt.is_correct ? (
                                <CheckCircle2 size={15} className="shrink-0" />
                              ) : (
                                <Circle size={15} className="shrink-0 opacity-50" />
                              )}
                              <span>{opt.option_text}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {!isEditing &&
                        q.question_type === "subjective" &&
                        q.rubrics &&
                        q.rubrics.length > 0 && (
                          <div>
                            <div className="text-xs font-semibold text-[var(--color-text-muted)] uppercase tracking-wider mb-2">
                              Grading rubric
                            </div>
                            <div className="flex flex-col gap-2">
                              {q.rubrics.map((r) => (
                                <div
                                  key={r.id}
                                  className="flex items-start justify-between gap-3 px-3.5 py-2.5 rounded-[var(--radius-sm)] bg-[var(--color-primary-soft)] border border-[var(--color-primary-border)]"
                                >
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold text-[var(--color-primary)]">
                                      {r.criterion_name}
                                    </div>
                                    <div className="text-xs text-[var(--color-text-secondary)] mt-0.5 leading-relaxed">
                                      {r.description}
                                    </div>
                                  </div>
                                  <span className="text-xs font-bold text-[var(--color-primary)] whitespace-nowrap tabular-nums shrink-0">
                                    {r.marks} pts
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Card padding="sm" className="lg:sticky lg:top-24">
        <div className="flex items-center gap-2 mb-3">
          <h3
            className="text-base font-bold text-[var(--color-text)] m-0"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Create Question
          </h3>
        </div>

        <form onSubmit={handleManualAdd} noValidate className="space-y-3">
          <div>
            <div className="text-xs font-semibold text-[var(--color-text-secondary)] mb-1.5">
              Question type
            </div>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[var(--radius-sm)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)]">
              {["mcq", "subjective"].map((type) => {
                const active = newQuestion.question_type === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      setNewQuestion({ ...newQuestion, question_type: type });
                      setManualFieldErrors({});
                    }}
                    className={`py-1.5 rounded-[var(--radius-xs)] text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? "bg-[var(--color-card)] text-[var(--color-primary)] shadow-[var(--shadow-xs)]"
                        : "bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                    }`}
                  >
                    {type === "mcq" ? "MCQ" : "Subjective"}
                  </button>
                );
              })}
            </div>
          </div>

          <FormField
            label="Question text"
            error={manualFieldErrors.question_text}
          >
            <Textarea
              ref={manualRefs.question_text}
              rows={2}
              error={Boolean(manualFieldErrors.question_text)}
              value={newQuestion.question_text}
              onChange={(e) => {
                setNewQuestion({ ...newQuestion, question_text: e.target.value });
                if (manualFieldErrors.question_text) {
                  setManualFieldErrors((p) => ({
                    ...p,
                    question_text: undefined,
                  }));
                }
              }}
              placeholder="Enter question content..."
            />
          </FormField>

          {newQuestion.question_type === "mcq" ? (
            <FormField
              label="Options (select the correct one)"
              error={manualFieldErrors.options}
            >
              <div className="space-y-2">
                {newQuestion.options.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2.5">
                    <button
                      type="button"
                      aria-label={`Mark option ${idx + 1} as correct`}
                      onClick={() => {
                        const updated = newQuestion.options.map((item, i) => ({
                          ...item,
                          is_correct: i === idx,
                        }));
                        setNewQuestion({ ...newQuestion, options: updated });
                        if (manualFieldErrors.options) {
                          setManualFieldErrors((p) => ({
                            ...p,
                            options: undefined,
                          }));
                        }
                      }}
                      className={`w-5 h-5 rounded-[var(--radius-full)] border-2 shrink-0 flex items-center justify-center cursor-pointer transition-colors ${
                        opt.is_correct
                          ? "border-[var(--color-success)] bg-[var(--color-success)]"
                          : "border-[var(--color-border-strong)] bg-transparent hover:border-[var(--color-primary)]"
                      }`}
                    >
                      {opt.is_correct && (
                        <span className="w-2 h-2 rounded-[var(--radius-full)] bg-[var(--color-primary-text)]" />
                      )}
                    </button>
                    <Input
                      ref={idx === 0 ? manualRefs.options : undefined}
                      type="text"
                      placeholder={`Option ${idx + 1}`}
                      value={opt.option_text}
                      error={Boolean(manualFieldErrors.options)}
                      onChange={(e) => {
                        const updated = newQuestion.options.map((item, i) =>
                          i === idx
                            ? { ...item, option_text: e.target.value }
                            : item
                        );
                        setNewQuestion({ ...newQuestion, options: updated });
                        if (manualFieldErrors.options) {
                          setManualFieldErrors((p) => ({
                            ...p,
                            options: undefined,
                          }));
                        }
                      }}
                    />
                  </div>
                ))}
              </div>
            </FormField>
          ) : (
            <FormField
              label="Model answer"
              error={manualFieldErrors.model_answer}
            >
              <Textarea
                ref={manualRefs.model_answer}
                rows={2}
                error={Boolean(manualFieldErrors.model_answer)}
                value={newQuestion.model_answer}
                onChange={(e) => {
                  setNewQuestion({
                    ...newQuestion,
                    model_answer: e.target.value,
                  });
                  if (manualFieldErrors.model_answer) {
                    setManualFieldErrors((p) => ({
                      ...p,
                      model_answer: undefined,
                    }));
                  }
                }}
                placeholder="Reference answer for AI grading..."
              />
            </FormField>
          )}

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Marks" error={manualFieldErrors.marks}>
              <Input
                ref={manualRefs.marks}
                type="number"
                min="1"
                error={Boolean(manualFieldErrors.marks)}
                value={newQuestion.marks}
                onChange={(e) => {
                  setNewQuestion({ ...newQuestion, marks: e.target.value });
                  if (manualFieldErrors.marks) {
                    setManualFieldErrors((p) => ({ ...p, marks: undefined }));
                  }
                }}
              />
            </FormField>
            <FormField label="Difficulty">
              <Select
                value={newQuestion.difficulty}
                onChange={(e) =>
                  setNewQuestion({ ...newQuestion, difficulty: e.target.value })
                }
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </Select>
            </FormField>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Bloom's level">
              <Select
                value={newQuestion.bloom_level}
                onChange={(e) =>
                  setNewQuestion({ ...newQuestion, bloom_level: e.target.value })
                }
              >
                {Object.entries(BLOOM_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Order" error={manualFieldErrors.order_index}>
              <Input
                ref={manualRefs.order_index}
                type="number"
                min="1"
                error={Boolean(manualFieldErrors.order_index)}
                value={newQuestion.order_index}
                onChange={(e) => {
                  setNewQuestion({ ...newQuestion, order_index: e.target.value });
                  if (manualFieldErrors.order_index) {
                    setManualFieldErrors((p) => ({
                      ...p,
                      order_index: undefined,
                    }));
                  }
                }}
              />
            </FormField>
          </div>

          {manualError && (
            <ErrorNotice
              message={manualError}
              compact
              onDismiss={() => setManualError("")}
            />
          )}

          <Button
            type="submit"
            fullWidth
            loading={addQuestionMutation.isPending}
            className="btn-fx-subtle"
          >
            <Plus size={15} />
            {addQuestionMutation.isPending ? "Adding..." : "Add question"}
          </Button>
        </form>
      </Card>
    </div>
  );
};

export default ExamBuilder;