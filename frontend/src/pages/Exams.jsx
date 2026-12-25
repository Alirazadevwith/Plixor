import { useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useApp } from "../hooks/useApp";
import api from "../api/api";
import friendlyError from "../lib/errors";
import { formatDateTime } from "../lib/dates";
import ErrorNotice from "../components/ErrorNotice";
import FieldError, { fieldInputStyle, focusFirstInvalid } from "../components/FieldError";
import ExamBuilder from "../components/ExamBuilder";
import { Pencil, Rocket, BarChart3, TrendingUp, Archive, X, Plus, AlertTriangle } from "lucide-react";

const inputStyle = {
  width: "100%",
  padding: "8px 12px",
  border: "1px solid #E2E8F0",
  borderRadius: 6,
  fontSize: 14,
  color: "#1A202C",
  background: "#FFFFFF",
  outline: "none",
  transition: "border-color 0.2s",
};

const labelStyle = {
  display: "block",
  fontSize: 12,
  fontWeight: 600,
  color: "#718096",
  textTransform: "uppercase",
  letterSpacing: "0.05em",
  marginBottom: 6,
};

const statusMap = {
  draft: { bg: "#FFFFF0", color: "#D69E2E", label: "Draft" },
  active: { bg: "#EBF4FF", color: "#4A90E2", label: "Active" },
  completed: { bg: "#F0FFF4", color: "#38A169", label: "Completed" },
  evaluated: { bg: "#F0FFF4", color: "#38A169", label: "Evaluated" },
  archived: { bg: "#EDF2F7", color: "#4A5568", label: "Archived" },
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
        title: "", subject: "", exam_type: "quiz", section_id: "",
        duration_minutes: 60, total_marks: 100, start_time: "", end_time: "", is_randomized: false,
      });
    },
    onError: (err) => setCreateError(friendlyError(err, "This exam could not be created.")),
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
    mutationFn: async (id) => { await api.delete(`/exams/${id}`); },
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
    // Publishing is refused when the answer key cannot grade correctly -- an
    // MCQ with no correct option, a written question with no rubric. The
    // server explains exactly what to fix, so show it rather than appearing
    // to do nothing.
    onError: (err) =>
      setPublishError(
        friendlyError(err, "This exam could not be published.")
      ),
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
    } else if (newExam.start_time && new Date(newExam.end_time) <= new Date(newExam.start_time)) {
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
      <div>
        <button
          onClick={() => setSelectedExamId(null)}
          style={{
            display: "flex", alignItems: "center", gap: 6,
            background: "none", border: "none", fontSize: 14, fontWeight: 500,
            color: "#4A90E2", cursor: "pointer", marginBottom: 20, padding: 0,
          }}
        >
          ← Back to Exams
        </button>
        <ExamBuilder exam={exam} />
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 28 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700, color: "#1A202C" }}>Examinations</h1>
          <p style={{ fontSize: 14, color: "#718096", marginTop: 4 }}>
            {isTeacher ? "Create, manage, and publish exams." : "View your available and graded exams."}
          </p>
        </div>
        {isTeacher && (
          <button
            onClick={() => setShowCreateModal(true)}
            style={{
              display: "flex", alignItems: "center", gap: 8,
              padding: "10px 20px", borderRadius: 6, border: "none",
              background: "#4A90E2", color: "#FFFFFF", fontSize: 14, fontWeight: 600, cursor: "pointer",
              transition: "background 0.2s",
            }}
            onMouseEnter={(e) => e.target.style.background = "#2C5F8A"}
            onMouseLeave={(e) => e.target.style.background = "#4A90E2"}
          >
            + New Exam
          </button>
        )}
      </div>

      {publishError && (
        <div style={{
        margin: "0 0 20px", padding: "14px 18px", background: "#FFF5F5",
        border: "1px solid #FED7D7", borderRadius: 8, color: "#C53030",
        fontSize: 13, lineHeight: 1.6, display: "flex", gap: 10,
        alignItems: "flex-start", justifyContent: "space-between",
        }}>
        <span style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span><strong>This exam can't be published yet.</strong> {publishError}</span>
        </span>
        <button
          type="button"
          onClick={() => setPublishError("")}
          style={{ border: "none", background: "transparent", color: "#C53030", cursor: "pointer", flexShrink: 0 }}
        >
          <X size={16} />
        </button>
        </div>
      )}

      {examsLoading ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 20 }}>
          {[1, 2, 3].map((i) => <div key={i} style={{ height: 240, borderRadius: 8 }} className="skeleton" />)}
        </div>
      ) : exams.length > 0 ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 20 }}>
          {exams.map((exam) => {
            const s = exam.archived_at ? statusMap.archived : statusMap[exam.status] || statusMap.draft;
            return (
              <div
                key={exam.id}
                style={{
                  background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 10,
                  boxShadow: "0 1px 3px rgba(0,0,0,0.08)", padding: "24px",
                  minHeight: 330,
                  display: "flex", flexDirection: "column", justifyContent: "space-between",
                  transition: "all 0.2s",
                }}
                onMouseEnter={(e) => { e.currentTarget.style.boxShadow = "0 4px 16px rgba(0,0,0,0.1)"; e.currentTarget.style.borderColor = "#4A90E2"; }}
                onMouseLeave={(e) => { e.currentTarget.style.boxShadow = "0 1px 3px rgba(0,0,0,0.08)"; e.currentTarget.style.borderColor = "#E2E8F0"; }}
              >
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                    <span style={{
                      padding: "3px 10px", borderRadius: 12, fontSize: 11, fontWeight: 600,
                      background: s.bg, color: s.color,
                    }}>
                      {s.label}
                    </span>
                    <span style={{ fontSize: 11, fontWeight: 600, color: "#718096", textTransform: "uppercase" }}>
                      {exam.exam_type}
                    </span>
                  </div>
                  <h3 style={{ fontSize: 20, fontWeight: 700, color: "#1A202C", margin: "2px 0 6px", letterSpacing: 0 }}>{exam.title}</h3>
                  <p style={{ fontSize: 13, color: "#718096", marginBottom: 16 }}>{exam.subject}</p>
                  <div style={{
                    display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12,
                    borderTop: "1px solid #E2E8F0", paddingTop: 16, marginBottom: 16,
                  }}>
                    <div>
                      <div style={{ fontSize: 11, color: "#718096", textTransform: "uppercase", fontWeight: 600, marginBottom: 2 }}>Duration</div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: "#1A202C" }}>{exam.duration_minutes} min</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: "#718096", textTransform: "uppercase", fontWeight: 600, marginBottom: 2 }}>Marks</div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: "#1A202C" }}>{exam.total_marks}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: "#718096", textTransform: "uppercase", fontWeight: 600, marginBottom: 2 }}>Starts</div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: "#1A202C" }}>{formatDateTime(exam.start_time)}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: "#718096", textTransform: "uppercase", fontWeight: 600, marginBottom: 2 }}>Ends</div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: "#1A202C" }}>{formatDateTime(exam.end_time)}</div>
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {isTeacher && (
                    <>
                      {exam.status === "draft" && (
                        <div style={{ display: "flex", gap: 8 }}>
                          <button
                            onClick={() => setSelectedExamId(exam.id)}
                            style={{
                              flex: 1, minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center", gap: 7, padding: "8px 12px", borderRadius: 6, border: "1px solid #4A90E2",
                              background: "transparent", color: "#4A90E2", fontSize: 13, fontWeight: 600, cursor: "pointer",
                              transition: "all 0.2s",
                            }}
                            onMouseEnter={(e) => e.target.style.background = "#EBF4FF"}
                            onMouseLeave={(e) => e.target.style.background = "transparent"}
                          >
                            <Pencil size={14} /> Build Questions
                          </button>
                          <button
                            onClick={() => publishExamMutation.mutate(exam.id)}
                            style={{
                              flex: 1, minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center", gap: 7, padding: "8px 12px", borderRadius: 6, border: "none",
                              background: "#38A169", color: "#FFFFFF", fontSize: 13, fontWeight: 600, cursor: "pointer",
                              transition: "background 0.2s",
                            }}
                            onMouseEnter={(e) => e.target.style.background = "#2F855A"}
                            onMouseLeave={(e) => e.target.style.background = "#38A169"}
                          >
                            <Rocket size={14} /> Publish
                          </button>
                        </div>
                      )}

                      {exam.status !== "draft" && (
                        <div style={{ display: "flex", gap: 8 }}>
                          <Link
                            to={`/results/${exam.id}`}
                            style={{
                              flex: 1, textAlign: "center", padding: "8px 12px", borderRadius: 6,
                              border: "1px solid #4A90E2", background: "transparent", color: "#4A90E2",
                              fontSize: 13, fontWeight: 600, textDecoration: "none", transition: "all 0.2s",
                            }}
                            onMouseEnter={(e) => e.currentTarget.style.background = "#EBF4FF"}
                            onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                          >
                            <BarChart3 size={14} /> Submissions
                          </Link>
                          <Link
                            to={`/analytics/${exam.id}`}
                            style={{
                              flex: 1, textAlign: "center", padding: "8px 12px", borderRadius: 6,
                              border: "1px solid #8B5CF6", background: "transparent", color: "#8B5CF6",
                              fontSize: 13, fontWeight: 600, textDecoration: "none", transition: "all 0.2s",
                            }}
                            onMouseEnter={(e) => e.currentTarget.style.background = "#F5F3FF"}
                            onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                          >
                            <TrendingUp size={14} /> Analytics
                          </Link>
                        </div>
                      )}

                      {!exam.archived_at && <button
                        onClick={() => deleteExamMutation.mutate(exam.id)}
                        style={{
                          width: "100%", minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center", gap: 7, padding: "8px 12px", borderRadius: 6,
                          border: "1px solid #E2E8F0", background: "transparent",
                          color: "#718096", fontSize: 13, fontWeight: 500, cursor: "pointer",
                          transition: "all 0.2s",
                        }}
                        onMouseEnter={(e) => { e.target.style.borderColor = "#E53E3E"; e.target.style.color = "#E53E3E"; e.target.style.background = "#FFF5F5"; }}
                        onMouseLeave={(e) => { e.target.style.borderColor = "#E2E8F0"; e.target.style.color = "#718096"; e.target.style.background = "transparent"; }}
                      >
                        <Archive size={14} /> Archive
                      </button>}
                    </>
                  )}

                  {isStudent && (
                    <>
                      {exam.status === "active" && (
                        <Link
                          to={`/exam/${exam.id}`}
                          style={{
                            display: "block", textAlign: "center", padding: "10px 16px", borderRadius: 6,
                            background: "#4A90E2", color: "#FFFFFF", fontSize: 14, fontWeight: 600,
                            textDecoration: "none", transition: "background 0.2s",
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.background = "#2C5F8A"}
                          onMouseLeave={(e) => e.currentTarget.style.background = "#4A90E2"}
                        >
                            {new Date(exam.start_time).getTime() > Date.now() ? "Join Lobby" : "Start Exam"}
                        </Link>
                      )}
                      {(exam.status === "completed" || exam.status === "evaluated") && (
                        <Link
                          to={`/results/${exam.id}`}
                          style={{
                            display: "block", textAlign: "center", padding: "10px 16px", borderRadius: 6,
                            border: "1px solid #4A90E2", background: "transparent", color: "#4A90E2",
                            fontSize: 14, fontWeight: 600, textDecoration: "none", transition: "all 0.2s",
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.background = "#EBF4FF"}
                          onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                        >
                          View Results
                        </Link>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div style={{
          textAlign: "center", padding: "48px 24px", background: "#FFFFFF",
          border: "1px solid #E2E8F0", borderRadius: 8, color: "#718096", fontSize: 14,
        }}>
          No examinations yet. Create your first exam to get started.
        </div>
      )}

      {showCreateModal && (
        <div style={{
          position: "fixed", inset: 0, display: "flex", alignItems: "center", justifyContent: "center",
          background: "rgba(0,0,0,0.5)", zIndex: 100, padding: 16,
        }}>
          <div style={{
            width: "100%", maxWidth: 560, background: "#FFFFFF", borderRadius: 12,
            boxShadow: "0 20px 60px rgba(0,0,0,0.15)", padding: 32, maxHeight: "90vh", overflowY: "auto",
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
              <h3 style={{ fontSize: 18, fontWeight: 600, color: "#1A202C" }}>Create Examination</h3>
              <button
                onClick={() => setShowCreateModal(false)}
                style={{ background: "none", border: "none", fontSize: 20, color: "#718096", cursor: "pointer" }}
              ><X size={18} /></button>
            </div>
            <form onSubmit={handleCreateExam} noValidate>
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                  <div>
                    <label style={labelStyle}>Title</label>
                    <input ref={examRefs.title} type="text" value={newExam.title}
                      onChange={(e) => updateExamField("title", e.target.value)}
                      aria-invalid={Boolean(fieldErrors.title)}
                      style={fieldInputStyle(inputStyle, Boolean(fieldErrors.title))} placeholder="Midterm Exam"
                      onFocus={(e) => { if (!fieldErrors.title) e.target.style.borderColor = "#4A90E2"; }}
                      onBlur={(e) => { if (!fieldErrors.title) e.target.style.borderColor = "#E2E8F0"; }} />
                    <FieldError message={fieldErrors.title} />
                  </div>
                  <div>
                    <label style={labelStyle}>Subject</label>
                    <input ref={examRefs.subject} type="text" value={newExam.subject}
                      onChange={(e) => updateExamField("subject", e.target.value)}
                      aria-invalid={Boolean(fieldErrors.subject)}
                      style={fieldInputStyle(inputStyle, Boolean(fieldErrors.subject))} placeholder="Database Systems"
                      onFocus={(e) => { if (!fieldErrors.subject) e.target.style.borderColor = "#4A90E2"; }}
                      onBlur={(e) => { if (!fieldErrors.subject) e.target.style.borderColor = "#E2E8F0"; }} />
                    <FieldError message={fieldErrors.subject} />
                  </div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                  <div>
                    <label style={labelStyle}>Exam Type</label>
                    <select value={newExam.exam_type} onChange={(e) => updateExamField("exam_type", e.target.value)}
                      style={{ ...inputStyle, cursor: "pointer" }}>
                      <option value="quiz">Quiz</option>
                      <option value="mid">Midterm</option>
                      <option value="final">Final Exam</option>
                    </select>
                  </div>
                  <div>
                    <label style={labelStyle}>Section</label>
                    <select ref={examRefs.section_id} value={newExam.section_id}
                      onChange={(e) => updateExamField("section_id", e.target.value)}
                      aria-invalid={Boolean(fieldErrors.section_id)}
                      style={fieldInputStyle({ ...inputStyle, cursor: "pointer" }, Boolean(fieldErrors.section_id))}>
                      <option value="">Select Section</option>
                      {sections.map((sec) => <option key={sec.id} value={sec.id}>{sec.name}</option>)}
                    </select>
                    <FieldError message={fieldErrors.section_id} />
                  </div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                  <div>
                    <label style={labelStyle}>Duration (min)</label>
                    <input ref={examRefs.duration_minutes} type="number" value={newExam.duration_minutes}
                      onChange={(e) => updateExamField("duration_minutes", e.target.value)}
                      aria-invalid={Boolean(fieldErrors.duration_minutes)}
                      style={fieldInputStyle(inputStyle, Boolean(fieldErrors.duration_minutes))} min="1"
                      onFocus={(e) => { if (!fieldErrors.duration_minutes) e.target.style.borderColor = "#4A90E2"; }}
                      onBlur={(e) => { if (!fieldErrors.duration_minutes) e.target.style.borderColor = "#E2E8F0"; }} />
                    <FieldError message={fieldErrors.duration_minutes} />
                  </div>
                  <div>
                    <label style={labelStyle}>Total Marks</label>
                    <input ref={examRefs.total_marks} type="number" value={newExam.total_marks}
                      onChange={(e) => updateExamField("total_marks", e.target.value)}
                      aria-invalid={Boolean(fieldErrors.total_marks)}
                      style={fieldInputStyle(inputStyle, Boolean(fieldErrors.total_marks))} min="1"
                      onFocus={(e) => { if (!fieldErrors.total_marks) e.target.style.borderColor = "#4A90E2"; }}
                      onBlur={(e) => { if (!fieldErrors.total_marks) e.target.style.borderColor = "#E2E8F0"; }} />
                    <FieldError message={fieldErrors.total_marks} />
                  </div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                  <div>
                    <label style={labelStyle}>Start Time</label>
                    <input ref={examRefs.start_time} type="datetime-local" value={newExam.start_time}
                      onChange={(e) => updateExamField("start_time", e.target.value)}
                      aria-invalid={Boolean(fieldErrors.start_time)}
                      style={fieldInputStyle(inputStyle, Boolean(fieldErrors.start_time))}
                      onFocus={(e) => { if (!fieldErrors.start_time) e.target.style.borderColor = "#4A90E2"; }}
                      onBlur={(e) => { if (!fieldErrors.start_time) e.target.style.borderColor = "#E2E8F0"; }} />
                    <FieldError message={fieldErrors.start_time} />
                  </div>
                  <div>
                    <label style={labelStyle}>End Time</label>
                    <input ref={examRefs.end_time} type="datetime-local" value={newExam.end_time}
                      onChange={(e) => updateExamField("end_time", e.target.value)}
                      aria-invalid={Boolean(fieldErrors.end_time)}
                      style={fieldInputStyle(inputStyle, Boolean(fieldErrors.end_time))}
                      onFocus={(e) => { if (!fieldErrors.end_time) e.target.style.borderColor = "#4A90E2"; }}
                      onBlur={(e) => { if (!fieldErrors.end_time) e.target.style.borderColor = "#E2E8F0"; }} />
                    <FieldError message={fieldErrors.end_time} />
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <input type="checkbox" id="exam-randomize" checked={newExam.is_randomized}
                    onChange={(e) => updateExamField("is_randomized", e.target.checked)}
                    style={{ width: 16, height: 16, cursor: "pointer" }} />
                  <label htmlFor="exam-randomize" style={{ fontSize: 14, color: "#4A5568", cursor: "pointer" }}>
                    Randomize question order
                  </label>
                </div>
                {createError && (
                  <ErrorNotice message={createError} compact onDismiss={() => setCreateError("")} />
                )}
                <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
                  <button type="button" onClick={() => setShowCreateModal(false)}
                    style={{ flex: 1, padding: "10px 16px", borderRadius: 6, border: "1px solid #E2E8F0", background: "#FFFFFF", color: "#4A5568", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>
                    Cancel
                  </button>
                  <button type="submit" disabled={createExamMutation.isPending}
                    style={{ flex: 1, padding: "10px 16px", borderRadius: 6, border: "none", background: "#4A90E2", color: "#FFFFFF", fontSize: 14, fontWeight: 600, cursor: createExamMutation.isPending ? "not-allowed" : "pointer", opacity: createExamMutation.isPending ? 0.6 : 1 }}>
                    {createExamMutation.isPending ? "Creating..." : "Create Exam"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Exams;
