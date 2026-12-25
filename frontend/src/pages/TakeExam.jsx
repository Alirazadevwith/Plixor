import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import api from "../api/api";
import friendlyError from "../lib/errors";
import { formatDateTime } from "../lib/dates";
import AnswerAttachment from "../components/AnswerAttachment";
import { AlertTriangle, ShieldCheck, CheckCircle2, PartyPopper, X } from "lucide-react";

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
  const scheduledStartAt = exam?.start_time ? new Date(exam.start_time).getTime() : NaN;
  const scheduledEndAt = exam?.end_time ? new Date(exam.end_time).getTime() : NaN;
  const secondsUntilStart = Number.isFinite(scheduledStartAt)
    ? Math.max(0, Math.ceil((scheduledStartAt - clockNow) / 1000))
    : 0;
  const examWindowExpired = Number.isFinite(scheduledEndAt) && clockNow > scheduledEndAt;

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
    onError: (error) => setStartError(friendlyError(error, "The exam could not be started. Please retry.")),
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
        handleAutoSubmit("Anti-cheat violation limit reached.", true);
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

      // Native alert()/confirm() block every browser event until dismissed.
      // During a fullscreen-locked exam that is actively harmful: the dialog
      // can drop fullscreen and register as a proctoring violation against a
      // student who did nothing wrong.
      if (data.isViolation || isViolationSubmit) {
        setAutoSubmitReason(
          "Your exam was submitted automatically because the integrity limit was reached."
        );
      } else if (data.isAutoSubmit) {
        setAutoSubmitReason("Time expired, so your exam was submitted automatically.");
      } else {
        setShowSubmitModal(true);
      }
    },
    onError: (error) => {
      setConfirmSubmit(false);
      setSubmitError(
        friendlyError(error, "Your exam could not be handed in. Please try again.")
      );
    },
  });

  const handleStartExam = () => {
    if (startMutation.isPending || examStarted) return;
    startRequestedRef.current = true;
    startMutation.mutate();
    enterFullscreen();
  };

  const enterFullscreen = () => {
    const el = document.documentElement;
    if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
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
    ) return;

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
      const remaining = Math.max(0, Math.round((expiresAt - Date.now()) / 1000));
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
        (e.key === "c" || e.key === "v" || e.key === "a" || e.key === "x" || e.key === "i")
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
      <div style={{
        minHeight: "100vh", background: "#F7F8FC", display: "flex",
        flexDirection: "column", alignItems: "center", justifyContent: "center",
        padding: 24, fontFamily: "'Inter', sans-serif", textAlign: "center",
      }}>
        <AlertTriangle size={48} color="#E53E3E" strokeWidth={1.75} style={{ marginBottom: 16 }} />
        <h2 style={{ fontSize: 20, fontWeight: 700, color: "#1A202C", marginBottom: 12 }}>
          Exam submitted
        </h2>
        <p style={{ fontSize: 14, color: "#718096", maxWidth: 440, lineHeight: 1.6, marginBottom: 24 }}>
          {autoSubmitReason} Your answers were saved and sent for grading.
        </p>
        <button
          type="button"
          onClick={() => navigate("/dashboard", { replace: true })}
          style={{
            padding: "12px 24px", borderRadius: 8, border: "none", background: "#4A90E2",
            color: "#FFFFFF", fontSize: 14, fontWeight: 600, cursor: "pointer",
          }}
        >
          Go to Dashboard
        </button>
      </div>
    );
  }

  if (isViolationSubmit) {
    return (
      <div style={{
        minHeight: "100vh",
        background: "#F7F8FC",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        fontFamily: "'Inter', sans-serif",
        textAlign: "center"
      }}>
        <AlertTriangle size={48} color="#E53E3E" strokeWidth={1.75} style={{ marginBottom: 16 }} />
        <h2 style={{ fontSize: 20, fontWeight: 700, color: "#E53E3E", marginBottom: 12 }}>Exam Terminated</h2>
        <p style={{ fontSize: 14, color: "#718096", maxWidth: 440, lineHeight: 1.6 }}>
          Exam auto-submitted due to violations. Redirecting to dashboard...
        </p>
      </div>
    );
  }

  if (!examStarted) {
    return (
      <div style={{
        minHeight: "100vh",
        background: "#F7F8FC",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        fontFamily: "'Inter', sans-serif",
      }}>
        <div style={{
          maxWidth: 560,
          width: "100%",
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 12,
          boxShadow: "0 4px 20px rgba(0,0,0,0.08)",
          padding: 40,
          textAlign: "center",
        }}>
          <div style={{
            width: 64, height: 64, borderRadius: "50%",
            background: "#EBF4FF", display: "flex", alignItems: "center", justifyContent: "center",
            margin: "0 auto 24px", fontSize: 28,
          }}>
            <ShieldCheck size={30} color="#4A90E2" strokeWidth={1.75} />
          </div>
          <h1 style={{ fontSize: 24, fontWeight: 700, color: "#1A202C", marginBottom: 8 }}>
            {exam?.title}
          </h1>
          <p style={{ fontSize: 14, color: "#718096", marginBottom: 24 }}>{exam?.subject}</p>

          <div style={{
            display: "flex", justifyContent: "center", gap: 32, marginBottom: 24,
            padding: "16px 0", borderTop: "1px solid #E2E8F0", borderBottom: "1px solid #E2E8F0",
          }}>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 11, color: "#718096", textTransform: "uppercase", fontWeight: 600, marginBottom: 4 }}>Duration</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: "#1A202C" }}>{exam?.duration_minutes} min</div>
            </div>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 11, color: "#718096", textTransform: "uppercase", fontWeight: 600, marginBottom: 4 }}>Total Marks</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: "#1A202C" }}>{exam?.total_marks}</div>
            </div>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 11, color: "#718096", textTransform: "uppercase", fontWeight: 600, marginBottom: 4 }}>Max Warnings</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: "#E53E3E" }}>2</div>
            </div>
          </div>

          <div style={{
            display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12,
            textAlign: "left", marginBottom: 20,
          }}>
            <div>
              <div style={{ fontSize: 11, color: "#718096", textTransform: "uppercase", fontWeight: 600, marginBottom: 4 }}>Starts</div>
              <div style={{ fontSize: 13, fontWeight: 600, color: "#1A202C" }}>{formatDateTime(exam?.start_time)}</div>
            </div>
            <div>
              <div style={{ fontSize: 11, color: "#718096", textTransform: "uppercase", fontWeight: 600, marginBottom: 4 }}>Ends</div>
              <div style={{ fontSize: 13, fontWeight: 600, color: "#1A202C" }}>{formatDateTime(exam?.end_time)}</div>
            </div>
          </div>

          {secondsUntilStart > 0 && !examWindowExpired && (
            <div style={{ background: "#EBF4FF", border: "1px solid #BBD7F5", borderRadius: 8, padding: "16px 20px", marginBottom: 20 }}>
              <div style={{ fontSize: 12, color: "#2C5F8A", fontWeight: 600, textTransform: "uppercase", marginBottom: 6 }}>Exam starts in</div>
              <div role="timer" aria-live="off" style={{ fontSize: 32, lineHeight: 1.2, fontWeight: 700, color: "#1A202C", fontVariantNumeric: "tabular-nums" }}>
                {formatCountdown(secondsUntilStart)}
              </div>
              <div style={{ fontSize: 12, color: "#4A5568", marginTop: 6 }}>The exam will begin automatically. Your duration starts at the scheduled time.</div>
            </div>
          )}
          {examWindowExpired && (
            <div role="alert" style={{ background: "#FFF5F5", border: "1px solid #FED7D7", borderRadius: 8, padding: 14, marginBottom: 20, color: "#9B2C2C", fontSize: 13 }}>
              This exam window has ended.
            </div>
          )}
          {startError && <p role="alert" style={{ color: "#C53030", fontSize: 13, marginBottom: 16 }}>{startError}</p>}

          <div style={{
            background: "#FFF5F5",
            border: "1px solid #FED7D7",
            borderRadius: 8,
            padding: "16px 20px",
            textAlign: "left",
            marginBottom: 24,
          }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: "#E53E3E", marginBottom: 10 }}>
              <AlertTriangle size={15} style={{ verticalAlign: "-2px", marginRight: 6 }} />Academic Integrity Rules
            </div>
            <ul style={{ listStyleType: "disc", paddingLeft: 20, display: "flex", flexDirection: "column", gap: 6 }}>
              {[
                "Examination locks to fullscreen mode.",
                "Exiting fullscreen or switching tabs triggers a warning.",
                "Copy, Paste, Cut, Select All are disabled.",
                "After 2 warnings, exam is auto-submitted.",
                "Your answers are auto-saved every 30 seconds.",
              ].map((rule) => (
                <li key={rule} style={{ fontSize: 13, color: "#4A5568", lineHeight: 1.5 }}>{rule}</li>
              ))}
            </ul>
          </div>

          <button
            onClick={handleStartExam}
            disabled={secondsUntilStart > 0 || examWindowExpired || startMutation.isPending}
            style={{
              width: "100%",
              padding: "14px 16px",
              borderRadius: 8,
              border: "none",
              background: secondsUntilStart > 0 || examWindowExpired || startMutation.isPending ? "#A0AEC0" : "#4A90E2",
              color: "#FFFFFF",
              fontSize: 16,
              fontWeight: 700,
              cursor: secondsUntilStart > 0 || examWindowExpired || startMutation.isPending ? "not-allowed" : "pointer",
              transition: "background 0.2s",
            }}
            onMouseEnter={(e) => e.target.style.background = "#2C5F8A"}
            onMouseLeave={(e) => e.target.style.background = "#4A90E2"}
          >
            {examWindowExpired
              ? "Exam window ended"
              : startMutation.isPending
                ? "Starting exam…"
                : startError
                  ? "Retry start"
                  : secondsUntilStart > 0
                    ? "Waiting for start time"
                    : "I Understand — Begin Exam"}
          </button>
        </div>
      </div>
    );
  }

  if (questionsLoading) {
    return (
      <div style={{
        minHeight: "100vh", background: "#F7F8FC",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        <div style={{
          width: 40, height: 40,
          border: "3px solid #E2E8F0",
          borderTopColor: "#4A90E2",
          borderRadius: "50%",
          animation: "spin 0.8s linear infinite",
        }} />
      </div>
    );
  }

  const currentQuestion = questions[currentQuestionIdx];
  const answeredCount = questions.filter(
    (q) =>
      localAnswers[q.id]?.optId ||
      (localAnswers[q.id]?.text && localAnswers[q.id].text.trim()) ||
      attachedQuestionIds[q.id]
  ).length;

  return (
    <div style={{
      minHeight: "100vh",
      background: "#F7F8FC",
      fontFamily: "'Inter', sans-serif",
    }}>
      <div style={{
        position: "sticky", top: 0, zIndex: 50,
        background: "#FFFFFF",
        borderBottom: "1px solid #E2E8F0",
        boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
        padding: "0 24px",
        height: 60,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
      }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: "#1A202C" }}>{exam?.title}</div>
          <div style={{ fontSize: 12, color: "#718096" }}>
            Question {currentQuestionIdx + 1} of {questions.length}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          {warningMsg && (
            <div style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "4px 12px", borderRadius: 6,
              background: "#FFF5F5", border: "1px solid #FED7D7",
              fontSize: 12, fontWeight: 600, color: "#E53E3E",
            }}>
              <AlertTriangle size={13} /> {warnings}/2 Warnings
            </div>
          )}
          <div style={{
            textAlign: "right",
            padding: "6px 16px",
            borderRadius: 8,
            background: isTimeLow ? "#FFF5F5" : "#F7F8FC",
            border: `1px solid ${isTimeLow ? "#FED7D7" : "#E2E8F0"}`,
          }}>
            <div style={{ fontSize: 10, color: "#718096", textTransform: "uppercase", fontWeight: 600, letterSpacing: "0.05em" }}>
              Time Left
            </div>
            <div style={{
              fontSize: 20, fontWeight: 700, fontFamily: "monospace",
              color: isTimeLow ? "#E53E3E" : "#1A202C",
            }}>
              {formatTime(timeLeft)}
            </div>
          </div>
        </div>
      </div>

      <div style={{
        maxWidth: 1100,
        margin: "0 auto",
        padding: 24,
        display: "grid",
        gridTemplateColumns: "1fr 200px",
        gap: 24,
        alignItems: "start",
      }}>
        <div style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 8,
          boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
          padding: 28,
        }}>
          <div style={{
            display: "flex", gap: 8, marginBottom: 16, fontSize: 12, color: "#718096",
          }}>
            <span style={{ padding: "2px 8px", borderRadius: 4, background: "#F7F8FC", fontWeight: 600 }}>
              {currentQuestion?.marks} marks
            </span>
            <span style={{ padding: "2px 8px", borderRadius: 4, background: "#F7F8FC", fontWeight: 600, textTransform: "capitalize" }}>
              {currentQuestion?.difficulty}
            </span>
            <span style={{ padding: "2px 8px", borderRadius: 4, background: "#F7F8FC", fontWeight: 600 }}>
              {currentQuestion?.question_type === "mcq" ? "MCQ" : "Subjective"}
            </span>
          </div>

          <h3 style={{ fontSize: 18, fontWeight: 600, color: "#1A202C", lineHeight: 1.6, marginBottom: 24 }}>
            {currentQuestion?.question_text}
          </h3>

          {currentQuestion?.question_type === "mcq" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {currentQuestion.options.map((opt) => {
                const isSelected = localAnswers[currentQuestion.id]?.optId === opt.id;
                return (
                  <div
                    key={opt.id}
                    onClick={() => handleOptionSelect(currentQuestion.id, opt.id)}
                    style={{
                      padding: "14px 16px",
                      borderRadius: 8,
                      border: `2px solid ${isSelected ? "#4A90E2" : "#E2E8F0"}`,
                      background: isSelected ? "#EBF4FF" : "#FFFFFF",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      transition: "all 0.2s",
                    }}
                    onMouseEnter={(e) => { if (!isSelected) e.currentTarget.style.borderColor = "#93B8E4"; }}
                    onMouseLeave={(e) => { if (!isSelected) e.currentTarget.style.borderColor = "#E2E8F0"; }}
                  >
                    <span style={{ fontSize: 14, color: "#1A202C" }}>{opt.option_text}</span>
                    <div style={{
                      width: 20, height: 20, borderRadius: "50%",
                      border: `2px solid ${isSelected ? "#4A90E2" : "#E2E8F0"}`,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      flexShrink: 0,
                    }}>
                      {isSelected && <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#4A90E2" }} />}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <>
              <textarea
              value={localAnswers[currentQuestion?.id]?.text || ""}
              onChange={(e) => handleTextChange(currentQuestion.id, e.target.value)}
              onBlur={() => handleTextBlur(currentQuestion.id)}
              style={{
                width: "100%",
                height: 240,
                padding: 16,
                border: "1px solid #E2E8F0",
                borderRadius: 8,
                fontSize: 14,
                color: "#1A202C",
                background: "#FFFFFF",
                outline: "none",
                resize: "none",
                lineHeight: 1.7,
                fontFamily: "'Inter', sans-serif",
                transition: "border-color 0.2s",
              }}
              placeholder="Write your answer here..."
              onFocus={(e) => e.target.style.borderColor = "#4A90E2"}
              />
              <AnswerAttachment
                submissionId={submissionId}
                questionId={currentQuestion.id}
                onAttachmentChange={(hasFile) =>
                  setAttachedQuestionIds((prev) => ({ ...prev, [currentQuestion.id]: hasFile }))
                }
              />
            </>
          )}

          <div style={{
            display: "flex", justifyContent: "space-between", alignItems: "center",
            borderTop: "1px solid #E2E8F0", paddingTop: 20, marginTop: 24,
          }}>
            <button
              onClick={() => setCurrentQuestionIdx((prev) => Math.max(0, prev - 1))}
              disabled={currentQuestionIdx === 0}
              style={{
                display: "flex", alignItems: "center", gap: 6,
                padding: "10px 20px", borderRadius: 6,
                border: "1px solid #E2E8F0", background: "#FFFFFF",
                color: currentQuestionIdx === 0 ? "#A0AEC0" : "#4A5568",
                fontSize: 14, fontWeight: 600,
                cursor: currentQuestionIdx === 0 ? "not-allowed" : "pointer",
                opacity: currentQuestionIdx === 0 ? 0.5 : 1,
              }}
            >
              ← Previous
            </button>
            {currentQuestionIdx < questions.length - 1 ? (
              <button
                onClick={() => setCurrentQuestionIdx((prev) => prev + 1)}
                style={{
                  display: "flex", alignItems: "center", gap: 6,
                  padding: "10px 20px", borderRadius: 6, border: "none",
                  background: "#4A90E2", color: "#FFFFFF",
                  fontSize: 14, fontWeight: 600, cursor: "pointer",
                  transition: "background 0.2s",
                }}
                onMouseEnter={(e) => e.target.style.background = "#2C5F8A"}
                onMouseLeave={(e) => e.target.style.background = "#4A90E2"}
              >
                Next →
              </button>
            ) : (
              <button
                onClick={handleManualSubmit}
                disabled={submitMutation.isPending}
                style={{
                  display: "flex", alignItems: "center", gap: 6,
                  padding: "10px 24px", borderRadius: 6, border: "none",
                  background: "#38A169", color: "#FFFFFF",
                  fontSize: 14, fontWeight: 700, cursor: "pointer",
                  transition: "background 0.2s",
                }}
                onMouseEnter={(e) => e.target.style.background = "#2F855A"}
                onMouseLeave={(e) => e.target.style.background = "#38A169"}
              >
                <CheckCircle2 size={15} /> Submit Exam
              </button>
            )}
          </div>
        </div>

        <div style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 8,
          boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
          padding: 16,
          position: "sticky",
          top: 84,
        }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: "#1A202C", marginBottom: 12 }}>
            Questions
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
            {questions.map((q, idx) => {
              const isAnswered =
                localAnswers[q.id]?.optId ||
                (localAnswers[q.id]?.text && localAnswers[q.id].text.trim()) ||
                attachedQuestionIds[q.id];
              const isCurrent = idx === currentQuestionIdx;
              return (
                <button
                  key={q.id}
                  onClick={() => setCurrentQuestionIdx(idx)}
                  style={{
                    width: "100%",
                    height: 36,
                    borderRadius: 6,
                    border: `1px solid ${isCurrent ? "#4A90E2" : isAnswered ? "#C6F6D5" : "#E2E8F0"}`,
                    background: isCurrent ? "#EBF4FF" : isAnswered ? "#F0FFF4" : "#FFFFFF",
                    color: isCurrent ? "#4A90E2" : isAnswered ? "#38A169" : "#718096",
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: "pointer",
                    transition: "all 0.15s",
                  }}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {confirmSubmit && (
        <div style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex",
          alignItems: "center", justifyContent: "center", zIndex: 10000,
          fontFamily: "'Inter', sans-serif",
        }}>
          <div style={{
            background: "#FFFFFF", borderRadius: 12, padding: 28, maxWidth: 420, width: "90%",
            boxShadow: "0 20px 25px -5px rgba(0,0,0,0.1)",
          }}>
            <h2 style={{ fontSize: 18, fontWeight: 700, color: "#1A202C", marginBottom: 10 }}>
              Submit your exam?
            </h2>
            <p style={{ fontSize: 14, color: "#4A5568", lineHeight: 1.6, marginBottom: 8 }}>
              You have answered {answeredCount} of {questions.length} questions.
            </p>
            <p style={{ fontSize: 13, color: "#718096", lineHeight: 1.6, marginBottom: 22 }}>
              You cannot return to this exam once it is submitted.
            </p>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={() => setConfirmSubmit(false)}
                disabled={submitMutation.isPending}
                style={{
                  padding: "10px 18px", borderRadius: 6, border: "1px solid #E2E8F0",
                  background: "#FFFFFF", color: "#4A5568", fontSize: 14, fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Keep working
              </button>
              <button
                type="button"
                onClick={() => submitMutation.mutate({})}
                disabled={submitMutation.isPending}
                style={{
                  padding: "10px 18px", borderRadius: 6, border: "none",
                  background: "#38A169", color: "#FFFFFF", fontSize: 14, fontWeight: 700,
                  cursor: submitMutation.isPending ? "wait" : "pointer",
                }}
              >
                {submitMutation.isPending ? "Submitting…" : "Submit exam"}
              </button>
            </div>
          </div>
        </div>
      )}

      {submitError && (
        <div style={{
          position: "fixed", bottom: 24, left: "50%", transform: "translateX(-50%)",
          zIndex: 10001, padding: "14px 18px", background: "#FFF5F5",
          border: "1px solid #FED7D7", borderRadius: 8, color: "#C53030",
          fontSize: 13, fontWeight: 500, boxShadow: "0 10px 15px -3px rgba(0,0,0,0.1)",
          display: "flex", alignItems: "center", gap: 10, maxWidth: 480,
        }}>
          <AlertTriangle size={16} style={{ flexShrink: 0 }} />
          <span>{submitError}</span>
          <button
            type="button"
            onClick={() => setSubmitError("")}
            style={{ border: "none", background: "transparent", color: "#C53030", cursor: "pointer" }}
          >
            <X size={15} />
          </button>
        </div>
      )}

      {showSubmitModal && (
        <div style={{
          position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
          background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center",
          justifyContent: "center", zIndex: 10000, fontFamily: "'Inter', sans-serif"
        }}>
          <div style={{
            background: "#FFFFFF", borderRadius: 12, padding: 32,
            maxWidth: 420, width: "90%", textAlign: "center",
            boxShadow: "0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04)"
          }}>
            <PartyPopper size={48} color="#38A169" strokeWidth={1.75} style={{ margin: "0 auto 16px" }} />
            <h2 style={{ fontSize: 20, fontWeight: 700, color: "#1A202C", marginBottom: 12 }}>Submission Successful!</h2>
            <p style={{ fontSize: 14, color: "#718096", marginBottom: 24, lineHeight: 1.5 }}>
              Your exam has been submitted successfully.
            </p>
            <button
              onClick={() => {
                setShowSubmitModal(false);
                navigate("/dashboard");
              }}
              style={{
                width: "100%", padding: "12px 16px", borderRadius: 8, border: "none",
                background: "#4A90E2", color: "#FFFFFF", fontSize: 14, fontWeight: 600,
                cursor: "pointer", transition: "background 0.2s"
              }}
              onMouseEnter={e => e.currentTarget.style.background = "#2C5F8A"}
              onMouseLeave={e => e.currentTarget.style.background = "#4A90E2"}
            >
              Go to Dashboard
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default TakeExam;
