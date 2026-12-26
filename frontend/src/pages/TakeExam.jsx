import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
  AlertTriangle,
  ShieldCheck,
  CheckCircle2,
  PartyPopper,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import api from "../api/api";
import friendlyError from "../lib/errors";
import { formatDateTime } from "../lib/dates";
import AnswerAttachment from "../components/AnswerAttachment";
import ErrorNotice from "../components/ErrorNotice";
import {
  Badge,
  Button,
  Card,
  LoadingState,
  Modal,
  Navbar,
  Textarea,
} from "../components/ui";

const TakeExam = () => {
  const { id: examId } = useParams();
  const navigate = useNavigate();
  const [submissionId, setSubmissionId] = useState(null);
  const [examStarted, setExamStarted] = useState(false);
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [localAnswers, setLocalAnswers] = useState({});
  const [attachedQuestionIds, setAttachedQuestionIds] = useState({});
  const [warnings, setWarnings] = useState(0);
  const [warningMsg, setWarningMsg] = useState("");
  const [timeLeft, setTimeLeft] = useState(0);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const [expiresAt, setExpiresAt] = useState(null);
  const [startError, setStartError] = useState("");
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [autoSubmitReason, setAutoSubmitReason] = useState("");
  const [isViolationSubmit, setIsViolationSubmit] = useState(false);
  const timerRef = useRef(null);
  const startRequestedRef = useRef(false);

  const { data: exam } = useQuery({
    queryKey: ["exam", examId],
    queryFn: async () => {
      const res = await api.get(`/exams/${examId}`);
      return res.data;
    },
  });
  const scheduledStartAt = exam?.start_time
    ? new Date(exam.start_time).getTime()
    : NaN;
  const scheduledEndAt = exam?.end_time
    ? new Date(exam.end_time).getTime()
    : NaN;
  const secondsUntilStart = Number.isFinite(scheduledStartAt)
    ? Math.max(0, Math.ceil((scheduledStartAt - clockNow) / 1000))
    : 0;
  const examWindowExpired =
    Number.isFinite(scheduledEndAt) && clockNow > scheduledEndAt;

  const { data: questions = [], isLoading: questionsLoading } = useQuery({
    queryKey: ["exam-questions", examId],
    queryFn: async () => {
      const res = await api.get(`/exams/${examId}/questions`);
      return res.data;
    },
    enabled: examStarted,
  });

  const startMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post(`/submissions/start/${examId}`);
      return res.data;
    },
    onSuccess: (data) => {
      setSubmissionId(data.submission_id);
      setExamStarted(true);
      const deadline = new Date(data.expires_at).getTime();
      setExpiresAt(deadline);
      setTimeLeft(Math.max(0, Math.round((deadline - Date.now()) / 1000)));
      setStartError("");
    },
    onError: (error) =>
      setStartError(
        friendlyError(error, "Couldn't start the exam. Please try again.")
      ),
  });

  const saveAnswerMutation = useMutation({
    mutationFn: async ({ qid, text, optId }) => {
      await api.post(`/submissions/${submissionId}/save-answer`, {
        question_id: qid,
        answer_text: text,
        selected_option_id: optId,
      });
    },
  });

  const logCheatingMutation = useMutation({
    mutationFn: async ({ eventType, eventData }) => {
      const res = await api.post(`/submissions/${submissionId}/cheating-log`, {
        event_type: eventType,
        event_data: eventData,
      });
      return res.data;
    },
    onSuccess: (data) => {
      setWarnings(data.warning_count);
      if (data.warning_count >= 2) {
        handleAutoSubmit("Exam submitted after leaving the page too many times.", true);
      }
    },
  });

  const submitMutation = useMutation({
    mutationFn: async ({ isAutoSubmit = false, isViolation = false } = {}) => {
      const info = {
        browser_info: navigator.userAgent,
        device_info: navigator.platform,
        ip_address: "127.0.0.1",
      };
      await api.post(`/submissions/${submissionId}/submit`, info);
      return { isAutoSubmit, isViolation };
    },
    onSuccess: (data) => {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      setConfirmSubmit(false);
      setSubmitError("");
      if (data.isViolation || isViolationSubmit) {
        setAutoSubmitReason(
          "Your exam was submitted automatically after repeated warning alerts."
        );
      } else if (data.isAutoSubmit) {
        setAutoSubmitReason(
          "Time's up — your exam was submitted automatically."
        );
      } else {
        setShowSubmitModal(true);
      }
    },
    onError: (error) => {
      setConfirmSubmit(false);
      setSubmitError(
        friendlyError(
          error,
          "We couldn't submit your exam. Please try again."
        )
      );
    },
  });

  const enterFullscreen = () => {
    const el = document.documentElement;
    if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
  };

  const handleStartExam = () => {
    if (startMutation.isPending || examStarted) return;
    startRequestedRef.current = true;
    startMutation.mutate();
    enterFullscreen();
  };

  useEffect(() => {
    if (examStarted) return;
    const clockInterval = setInterval(() => setClockNow(Date.now()), 1000);
    return () => clearInterval(clockInterval);
  }, [examStarted]);

  useEffect(() => {
    if (
      !exam ||
      exam.status !== "active" ||
      examStarted ||
      startMutation.isPending ||
      startRequestedRef.current ||
      !Number.isFinite(scheduledStartAt) ||
      !Number.isFinite(scheduledEndAt) ||
      clockNow < scheduledStartAt ||
      clockNow > scheduledEndAt
    ) {
      return;
    }

    startRequestedRef.current = true;
    enterFullscreen();
    startMutation.mutate();
  }, [clockNow, exam, examStarted, startMutation.isPending]);

  const handleAutoSubmit = (reason, isViolation = false) => {
    if (isViolation) {
      setIsViolationSubmit(true);
    }
    submitMutation.mutate({ isAutoSubmit: true, isViolation });
  };

  const handleManualSubmit = () => setConfirmSubmit(true);

  const handleOptionSelect = (qid, optionId) => {
    setLocalAnswers((prev) => ({
      ...prev,
      [qid]: { ...prev[qid], optId: optionId },
    }));
    saveAnswerMutation.mutate({ qid, text: null, optId: optionId });
  };

  const handleTextChange = (qid, text) => {
    setLocalAnswers((prev) => ({
      ...prev,
      [qid]: { ...prev[qid], text },
    }));
  };

  const handleTextBlur = (qid) => {
    const ans = localAnswers[qid];
    if (ans) {
      saveAnswerMutation.mutate({ qid, text: ans.text, optId: null });
    }
  };

  useEffect(() => {
    if (!examStarted || !submissionId || !expiresAt) return;

    timerRef.current = setInterval(() => {
      const remaining = Math.max(
        0,
        Math.round((expiresAt - Date.now()) / 1000)
      );
      setTimeLeft(remaining);
      if (remaining <= 0) {
        clearInterval(timerRef.current);
        handleAutoSubmit("Time limit expired.");
      }
    }, 1000);

    return () => clearInterval(timerRef.current);
  }, [examStarted, submissionId, expiresAt]);

  useEffect(() => {
    if (!examStarted || !submissionId) return;

    const autoSaveInterval = setInterval(() => {
      Object.entries(localAnswers).forEach(([qid, ans]) => {
        saveAnswerMutation.mutate({ qid, text: ans.text, optId: ans.optId });
      });
    }, 30000);

    return () => clearInterval(autoSaveInterval);
  }, [examStarted, submissionId, localAnswers]);

  useEffect(() => {
    if (!examStarted || !submissionId) return;

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setWarningMsg("Fullscreen exited!");
        logCheatingMutation.mutate({
          eventType: "fullscreen_exit",
          eventData: "Exited fullscreen mode",
        });
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        setWarningMsg("Tab switch detected!");
        logCheatingMutation.mutate({
          eventType: "tab_switch",
          eventData: "Switched tab/minimized window",
        });
      }
    };

    const handleContextMenu = (e) => e.preventDefault();

    const handleKeyDown = (e) => {
      if (
        e.ctrlKey &&
        (e.key === "c" ||
          e.key === "v" ||
          e.key === "a" ||
          e.key === "x" ||
          e.key === "i")
      ) {
        e.preventDefault();
        setWarningMsg("Copy/Paste/Select All disabled.");
        logCheatingMutation.mutate({
          eventType: "key_violation",
          eventData: `Pressed Ctrl+${e.key}`,
        });
      }
    };

    const handleCopyPaste = (e) => e.preventDefault();

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    document.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("copy", handleCopyPaste);
    document.addEventListener("paste", handleCopyPaste);

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      document.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("copy", handleCopyPaste);
      document.removeEventListener("paste", handleCopyPaste);
    };
  }, [examStarted, submissionId]);

  const formatTime = (secs) => {
    const mins = Math.floor(secs / 60);
    const s = secs % 60;
    return `${mins.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const formatCountdown = (secs) => {
    const hours = Math.floor(secs / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    const seconds = secs % 60;
    return hours > 0
      ? `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
      : `${String(mins).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  };

  const isTimeLow = timeLeft > 0 && timeLeft <= 300;

  if (autoSubmitReason) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-transparent">
        <Card padding="lg" className="w-full max-w-md text-center">
          <div className="w-14 h-14 mx-auto mb-5 rounded-[var(--radius-full)] bg-[var(--color-danger-soft)] text-[var(--color-danger)] flex items-center justify-center">
            <AlertTriangle size={28} />
          </div>
          <h2
            className="text-xl font-bold text-[var(--color-text)] m-0"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Exam submitted
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed mt-2.5 mb-6">
            {autoSubmitReason} Your answers were saved and sent for grading.
          </p>
          <Button onClick={() => navigate("/dashboard", { replace: true })}>
            Go to dashboard
          </Button>
        </Card>
      </div>
    );
  }

  if (isViolationSubmit) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-transparent">
        <Card padding="lg" className="w-full max-w-md text-center">
          <div className="w-14 h-14 mx-auto mb-5 rounded-[var(--radius-full)] bg-[var(--color-danger-soft)] text-[var(--color-danger)] flex items-center justify-center">
            <AlertTriangle size={28} />
          </div>
          <h2
            className="text-xl font-bold text-[var(--color-danger)] m-0"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Exam terminated
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed mt-2.5 mb-0">
            Your exam was submitted automatically due to integrity violations.
          </p>
        </Card>
      </div>
    );
  }

  if (!examStarted) {
    return (
      <div className="min-h-screen flex flex-col bg-transparent">
        <Navbar
          left={
            <Button
              variant="navbar"
              size="sm"
              onClick={() => navigate("/dashboard")}
            >
              <ArrowLeft size={15} />
              Dashboard
            </Button>
          }
        />
        <div className="flex-1 flex items-center justify-center p-5 sm:p-8">
          <Card padding="lg" className="w-full max-w-xl text-center">
            <div className="w-16 h-16 mx-auto mb-5 rounded-[var(--radius-full)] bg-[var(--color-primary-soft)] text-[var(--color-primary)] flex items-center justify-center">
              <ShieldCheck size={30} />
            </div>
            <h1
              className="text-2xl sm:text-3xl font-extrabold text-[var(--color-text)] m-0"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {exam?.title}
            </h1>
            <p className="text-sm text-[var(--color-text-muted)] mt-1.5 mb-6">
              {exam?.subject}
            </p>

            <div className="grid grid-cols-3 gap-4 py-4 border-y border-[var(--color-border)] mb-5">
              <div>
                <div className="text-[11px] font-semibold uppercase text-[var(--color-text-muted)]">
                  Duration
                </div>
                <div className="text-lg font-bold text-[var(--color-text)] tabular-nums mt-1">
                  {exam?.duration_minutes} min
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase text-[var(--color-text-muted)]">
                  Total marks
                </div>
                <div className="text-lg font-bold text-[var(--color-text)] tabular-nums mt-1">
                  {exam?.total_marks}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase text-[var(--color-text-muted)]">
                  Max warnings
                </div>
                <div className="text-lg font-bold text-[var(--color-danger)] tabular-nums mt-1">
                  2
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left mb-5">
              <div className="p-3 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)]">
                <div className="text-[11px] font-semibold uppercase text-[var(--color-text-muted)]">
                  Starts
                </div>
                <div className="text-xs sm:text-sm font-semibold text-[var(--color-text)] tabular-nums mt-0.5">
                  {formatDateTime(exam?.start_time)}
                </div>
              </div>
              <div className="p-3 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)]">
                <div className="text-[11px] font-semibold uppercase text-[var(--color-text-muted)]">
                  Ends
                </div>
                <div className="text-xs sm:text-sm font-semibold text-[var(--color-text)] tabular-nums mt-0.5">
                  {formatDateTime(exam?.end_time)}
                </div>
              </div>
            </div>

            {secondsUntilStart > 0 && !examWindowExpired && (
              <div className="p-4 rounded-[var(--radius-md)] bg-[var(--color-primary-soft)] border border-[var(--color-primary-border)] mb-5">
                <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-primary)] mb-1">
                  Exam starts in
                </div>
                <div
                  role="timer"
                  aria-live="off"
                  className="text-3xl font-extrabold text-[var(--color-text)] font-mono tabular-nums"
                >
                  {formatCountdown(secondsUntilStart)}
                </div>
                <div className="text-xs text-[var(--color-text-secondary)] mt-1.5">
                  The exam begins automatically when the scheduled window opens.
                </div>
              </div>
            )}

            {examWindowExpired && (
              <div className="mb-5 text-left">
                <ErrorNotice message="This exam window has ended." compact />
              </div>
            )}

            {startError && (
              <div className="mb-5 text-left">
                <ErrorNotice message={startError} compact />
              </div>
            )}

            <div className="p-4 sm:p-5 rounded-[var(--radius-md)] bg-[var(--color-danger-soft)] border border-[var(--color-danger-border)] text-left mb-6">
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--color-danger)] mb-2.5">
                <AlertTriangle size={15} />
                Academic integrity rules
              </div>
              <ul className="list-disc pl-5 m-0 space-y-1.5 text-xs sm:text-sm text-[var(--color-text-secondary)] leading-relaxed">
                <li>Examination runs in fullscreen mode.</li>
                <li>Exiting fullscreen or switching tabs triggers a warning.</li>
                <li>Copy, paste, cut, and select-all shortcuts are disabled.</li>
                <li>After 2 warnings, the exam is submitted automatically.</li>
                <li>Your answers auto-save every 30 seconds.</li>
              </ul>
            </div>

            <Button
              size="lg"
              fullWidth
              loading={startMutation.isPending}
              disabled={
                secondsUntilStart > 0 ||
                examWindowExpired ||
                startMutation.isPending
              }
              onClick={handleStartExam}
            >
              {examWindowExpired
                ? "Exam window ended"
                : startMutation.isPending
                  ? "Starting exam..."
                  : startError
                    ? "Retry start"
                    : secondsUntilStart > 0
                      ? "Waiting for start time"
                      : "I understand — begin exam"}
            </Button>
          </Card>
        </div>
      </div>
    );
  }

  if (questionsLoading) {
    return <LoadingState label="Loading exam questions..." fullScreen />;
  }

  const currentQuestion = questions[currentQuestionIdx];
  const answeredCount = questions.filter(
    (q) =>
      localAnswers[q.id]?.optId ||
      (localAnswers[q.id]?.text && localAnswers[q.id].text.trim()) ||
      attachedQuestionIds[q.id]
  ).length;

  return (
    <div className="min-h-screen flex flex-col bg-transparent">
      <Navbar
        left={
          <div className="min-w-0">
            <div
              className="text-sm sm:text-base font-bold truncate"
              style={{
                color: "var(--color-navbar-text)",
                fontFamily: "var(--font-display)",
              }}
            >
              {exam?.title}
            </div>
            <div
              className="text-xs tabular-nums"
              style={{ color: "var(--color-navbar-muted)" }}
            >
              Question {currentQuestionIdx + 1} of {questions.length} ·{" "}
              {answeredCount} answered
            </div>
          </div>
        }
        right={
          <div className="flex items-center gap-2 sm:gap-3">
            {warningMsg && (
              <Badge tone="danger" className="hidden sm:inline-flex">
                <AlertTriangle size={12} />
                {warnings}/2 Warnings
              </Badge>
            )}
            <div
              className={`px-3 sm:px-4 py-1.5 rounded-[var(--radius-sm)] border text-right ${
                isTimeLow
                  ? "bg-[var(--color-danger-soft)] border-[var(--color-danger-border)] text-[var(--color-danger)]"
                  : "bg-[var(--color-surface-subtle)] border-[var(--color-border)] text-[var(--color-text)]"
              }`}
            >
              <div className="text-[10px] font-semibold uppercase tracking-wider opacity-75">
                Time left
              </div>
              <div className="text-base sm:text-lg font-bold font-mono tabular-nums leading-none mt-0.5">
                {formatTime(timeLeft)}
              </div>
            </div>
          </div>
        }
      />

      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 plixor-exam-grid">
        <Card padding="lg" className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="primary" className="tabular-nums">
              {currentQuestion?.marks} marks
            </Badge>
            <Badge tone="neutral" className="capitalize">
              {currentQuestion?.difficulty}
            </Badge>
            <Badge tone="info">
              {currentQuestion?.question_type === "mcq" ? "MCQ" : "Subjective"}
            </Badge>
          </div>

          <h2
            className="text-lg sm:text-xl font-semibold text-[var(--color-text)] leading-relaxed m-0"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {currentQuestion?.question_text}
          </h2>

          {currentQuestion?.question_type === "mcq" ? (
            <div className="flex flex-col gap-2.5">
              {currentQuestion.options.map((opt) => {
                const isSelected =
                  localAnswers[currentQuestion.id]?.optId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      handleOptionSelect(currentQuestion.id, opt.id)
                    }
                    className={`w-full text-left px-4 py-3.5 rounded-[var(--radius-md)] border-2 flex items-center justify-between gap-4 cursor-pointer transition-all ${
                      isSelected
                        ? "border-[var(--color-primary)] bg-[var(--color-primary-soft)]"
                        : "border-[var(--color-border)] bg-[var(--color-card)] hover:border-[var(--color-primary-border)]"
                    }`}
                  >
                    <span className="text-sm text-[var(--color-text)] leading-relaxed">
                      {opt.option_text}
                    </span>
                    <span
                      className={`w-5 h-5 rounded-[var(--radius-full)] border-2 shrink-0 flex items-center justify-center ${
                        isSelected
                          ? "border-[var(--color-primary)]"
                          : "border-[var(--color-border-strong)]"
                      }`}
                    >
                      {isSelected && (
                        <span className="w-2.5 h-2.5 rounded-[var(--radius-full)] bg-[var(--color-primary)]" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div>
              <Textarea
                rows={10}
                value={localAnswers[currentQuestion?.id]?.text || ""}
                onChange={(e) =>
                  handleTextChange(currentQuestion.id, e.target.value)
                }
                onBlur={() => handleTextBlur(currentQuestion.id)}
                placeholder="Write your answer here..."
              />
              <AnswerAttachment
                submissionId={submissionId}
                questionId={currentQuestion.id}
                onAttachmentChange={(hasFile) =>
                  setAttachedQuestionIds((prev) => ({
                    ...prev,
                    [currentQuestion.id]: hasFile,
                  }))
                }
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-5 border-t border-[var(--color-border)]">
            <Button
              variant="secondary"
              disabled={currentQuestionIdx === 0}
              onClick={() =>
                setCurrentQuestionIdx((prev) => Math.max(0, prev - 1))
              }
            >
              <ArrowLeft size={15} />
              Previous
            </Button>
            {currentQuestionIdx < questions.length - 1 ? (
              <Button
                onClick={() => setCurrentQuestionIdx((prev) => prev + 1)}
              >
                Next
                <ArrowRight size={15} />
              </Button>
            ) : (
              <Button
                variant="success"
                loading={submitMutation.isPending}
                onClick={handleManualSubmit}
              >
                <CheckCircle2 size={15} />
                Submit exam
              </Button>
            )}
          </div>
        </Card>

        <Card padding="sm" className="lg:sticky lg:top-24">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-3">
            Questions
          </div>
          <div className="grid grid-cols-5 lg:grid-cols-4 gap-2">
            {questions.map((q, idx) => {
              const isAnswered =
                localAnswers[q.id]?.optId ||
                (localAnswers[q.id]?.text && localAnswers[q.id].text.trim()) ||
                attachedQuestionIds[q.id];
              const isCurrent = idx === currentQuestionIdx;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentQuestionIdx(idx)}
                  className={`h-9 rounded-[var(--radius-sm)] border text-xs font-bold tabular-nums cursor-pointer transition-all ${
                    isCurrent
                      ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-primary-text)]"
                      : isAnswered
                        ? "border-[var(--color-success-border)] bg-[var(--color-success-soft)] text-[var(--color-success)]"
                        : "border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-[var(--color-text-muted)] hover:border-[var(--color-border-strong)]"
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </Card>
      </main>

      <Modal
        open={confirmSubmit}
        onClose={() => !submitMutation.isPending && setConfirmSubmit(false)}
        title="Submit your exam?"
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={submitMutation.isPending}
              onClick={() => setConfirmSubmit(false)}
            >
              Keep working
            </Button>
            <Button
              variant="success"
              loading={submitMutation.isPending}
              onClick={() => submitMutation.mutate({})}
            >
              {submitMutation.isPending ? "Submitting..." : "Submit exam"}
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--color-text)] leading-relaxed m-0">
          You have answered{" "}
          <strong className="tabular-nums">{answeredCount}</strong> of{" "}
          <strong className="tabular-nums">{questions.length}</strong>{" "}
          questions.
        </p>
        <p className="text-sm text-[var(--color-text-muted)] leading-relaxed mt-2 mb-0">
          You cannot return to this exam once it is submitted.
        </p>
      </Modal>

      {submitError && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[140] w-[calc(100%-2rem)] max-w-md shadow-[var(--shadow-lg)]">
          <ErrorNotice
            message={submitError}
            compact
            onDismiss={() => setSubmitError("")}
          />
        </div>
      )}

      <Modal
        open={showSubmitModal}
        onClose={() => {
          setShowSubmitModal(false);
          navigate("/dashboard");
        }}
        size="sm"
        ariaLabel="Submission successful"
      >
        <div className="text-center py-2">
          <div className="w-16 h-16 mx-auto mb-5 rounded-[var(--radius-full)] bg-[var(--color-success-soft)] text-[var(--color-success)] flex items-center justify-center">
            <PartyPopper size={30} />
          </div>
          <h2
            className="text-xl font-bold text-[var(--color-text)] m-0"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Submission successful
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)] mt-2 mb-6 leading-relaxed">
            Your exam has been submitted and saved for evaluation.
          </p>
          <Button
            fullWidth
            onClick={() => {
              setShowSubmitModal(false);
              navigate("/dashboard");
            }}
          >
            Go to dashboard
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default TakeExam;
