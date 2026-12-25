import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import api from "../api/api";
import friendlyError from "../lib/errors";
import { formatDateTime } from "../lib/dates";
import SubmissionStatusBadge from "../components/SubmissionStatusBadge";
import { ClipboardList, Clock, BarChart3, Upload, Layers3, Trash2, ChevronLeft, ChevronRight, X, FileCheck2, Inbox, FolderOpen, ArrowRight } from "lucide-react";

const StatValue = ({ label, value, loading, first = false }) => (
  <div style={{
    flex: 1,
    minWidth: 0,
    paddingLeft: first ? 0 : 16,
    borderLeft: first ? "none" : "1px solid #E2E8F0",
  }}>
    <div style={{
      fontSize: 10,
      fontWeight: 700,
      textTransform: "uppercase",
      color: "#718096",
      lineHeight: 1.4,
      marginBottom: 5,
    }}>
      {label}
    </div>
    <div style={{ fontSize: 26, lineHeight: 1, fontWeight: 700, color: "#1A202C" }}>
      {loading ? (
        <div style={{ width: 34, height: 22, borderRadius: 4 }} className="skeleton" />
      ) : value}
    </div>
  </div>
);

const StudentDashboard = () => {
  const [uploadError, setUploadError] = useState("");
  const [studyDeck, setStudyDeck] = useState(null);
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const queryClient = useQueryClient();

  const { data: flashcardDecks = [], isLoading: flashcardsLoading } = useQuery({
    queryKey: ["flashcard-decks"],
    queryFn: async () => (await api.get("/flashcards/decks")).data,
  });

  const generateDeck = useMutation({
    mutationFn: async (file) => {
      const form = new FormData();
      form.append("file", file);
      return (await api.post("/flashcards/generate", form, {
        headers: { "Content-Type": "multipart/form-data" },
      })).data;
    },
    onSuccess: () => {
      setUploadError("");
      queryClient.invalidateQueries({ queryKey: ["flashcard-decks"] });
    },
    onError: (error) => setUploadError(friendlyError(error, "Flashcards could not be generated.")),
  });

  const deleteDeck = useMutation({
    mutationFn: async (deckId) => (await api.delete(`/flashcards/decks/${deckId}`)).data,
    onSuccess: (_, deckId) => {
      if (studyDeck?.id === deckId) setStudyDeck(null);
      queryClient.invalidateQueries({ queryKey: ["flashcard-decks"] });
    },
  });

  const openDeck = async (deckId) => {
    try {
      const deck = (await api.get(`/flashcards/decks/${deckId}`)).data;
      setStudyDeck(deck);
      setCardIndex(0);
      setCardFlipped(false);
    } catch (error) {
      setUploadError(friendlyError(error, "This flashcard deck could not be opened."));
    }
  };

  const moveCard = (direction) => {
    if (!studyDeck?.cards?.length) return;
    setCardIndex((current) => (current + direction + studyDeck.cards.length) % studyDeck.cards.length);
    setCardFlipped(false);
  };

  const { data: studentAvailableExams = [], isLoading: studentAvailableLoading } = useQuery({
    queryKey: ["student-available-exams"],
    queryFn: async () => {
      const res = await api.get("/exams/student/available");
      return res.data;
    },
    refetchInterval: 15000,
  });

  const { data: exams = [], isLoading: examsLoading } = useQuery({
    queryKey: ["exams"],
    queryFn: async () => {
      const res = await api.get("/exams");
      return res.data;
    },
    refetchInterval: 15000,
  });

  const { data: studentAssignments = [], isLoading: studentAssignmentsLoading } = useQuery({
    queryKey: ["student-assignments"],
    queryFn: async () => {
      const res = await api.get("/assignments/student/available");
      return res.data;
    },
  });

  const { data: mySubmissions = [], isLoading: mySubmissionsLoading } = useQuery({
    queryKey: ["my-submissions"],
    queryFn: async () => {
      const res = await api.get("/submissions/my");
      return res.data;
    },
  });

  return (
    <>
      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))",
        gap: 1,
        background: "#E2E8F0",
        border: "1px solid #E2E8F0",
        borderRadius: 8,
        overflow: "hidden",
        boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
        marginBottom: 28,
      }}>
        <section style={{ padding: "17px 20px", background: "#FFFFFF" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14, color: "#2F67D8" }}>
            <ClipboardList size={17} />
            <h3 style={{ margin: 0, color: "#1A202C", fontSize: 12, fontWeight: 700 }}>Exams</h3>
          </div>
          <div style={{ display: "flex", alignItems: "center" }}>
            <StatValue label="Available" value={studentAvailableExams.length} loading={studentAvailableLoading} first />
            <StatValue label="Completed" value={mySubmissions.filter((s) => s.status !== "in_progress").length} loading={mySubmissionsLoading} />
          </div>
        </section>
        <section style={{ padding: "17px 20px", background: "#FFFFFF" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14, color: "#38A169" }}>
            <Layers3 size={17} />
            <h3 style={{ margin: 0, color: "#1A202C", fontSize: 12, fontWeight: 700 }}>Assignments</h3>
          </div>
          <div style={{ display: "flex", alignItems: "center" }}>
            <StatValue label="Active" value={studentAssignments.filter((a) => a.state === "not_started" || a.state === "draft").length} loading={studentAssignmentsLoading} first />
            <StatValue label="Completed" value={studentAssignments.filter((a) => ["submitted", "evaluated", "grading_failed"].includes(a.state)).length} loading={studentAssignmentsLoading} />
          </div>
        </section>
      </div>

      <div style={{
        display: "flex",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 16,
        background: "#FFFFFF",
        border: "1px solid #E2E8F0",
        borderRadius: 8,
        boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
        padding: "16px 20px",
        marginBottom: 28,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, flex: "1 1 260px", minWidth: 0 }}>
          <div aria-hidden="true" style={{ position: "relative", width: 82, height: 62, flexShrink: 0 }}>
            <div style={{ position: "absolute", left: 8, top: 8, width: 66, height: 44, border: "1px solid #D9E6F6", borderRadius: 10, background: "#F8FBFF", transform: "rotate(-7deg)" }} />
            <div style={{ position: "absolute", left: 6, top: 7, width: 66, height: 44, border: "1px solid #D9E6F6", borderRadius: 10, background: "#FFFFFF", transform: "rotate(5deg)" }} />
            <div style={{ position: "absolute", left: 4, top: 6, width: 68, height: 46, padding: "7px 8px", boxSizing: "border-box", border: "1px solid #D9E6F6", borderRadius: 10, background: "#FFFFFF", boxShadow: "0 2px 5px rgba(51, 91, 140, 0.08)" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", color: "#4A90E2", fontSize: 7, fontWeight: 700 }}>
                <span>PLIXOR</span>
              </div>
              <div style={{ width: 38, height: 4, marginTop: 7, borderRadius: 4, background: "#C6DAF3" }} />
              <div style={{ width: 27, height: 4, marginTop: 4, borderRadius: 4, background: "#E4ECF6" }} />
            </div>
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ marginBottom: 5, color: "#2F67D8", fontSize: 9, fontWeight: 700, textTransform: "uppercase" }}>
              Study Corner
            </div>
            <h3 style={{ fontSize: 15, fontWeight: 700, color: "#1A202C", margin: 0 }}>Flashcards</h3>
            <p style={{ margin: "5px 0 0", color: "#718096", fontSize: 12 }}>Review your study flashcards</p>
          </div>
        </div>
        <Link to="/flashcards" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 9, color: "#2F67D8", fontSize: 12, fontWeight: 600, textDecoration: "none", border: "1px solid #D5E4F7", background: "#F7FAFF", padding: "10px 16px", borderRadius: 6, whiteSpace: "nowrap" }}>
          Open Flashcards <ArrowRight size={15} />
        </Link>
      </div>

      <div style={{
        background: "#FFFFFF",
        border: "1px solid #E2E8F0",
        borderRadius: 8,
        boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
        padding: "20px 24px",
      }}>
        <div style={{ marginBottom: 20 }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, color: "#1A202C", margin: 0 }}>
            Available & Upcoming Assessments
          </h3>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 12 }}>
            <div style={{ width: 44, height: 44, borderRadius: 8, background: "#F7F8FC", display: "flex", alignItems: "center", justifyContent: "center", color: "#2F67D8" }}>
              <FileCheck2 size={21} />
            </div>
            <p style={{ margin: 0, color: "#718096", fontSize: 13 }}>Your currently available assessments</p>
          </div>
        </div>
        {studentAvailableLoading ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {[1, 2].map((i) => (
              <div key={i} style={{ height: 100, borderRadius: 8 }} className="skeleton" />
            ))}
          </div>
        ) : (studentAvailableExams.length + studentAssignments.filter((a) => a.state === "not_started" || a.state === "draft").length) > 0 ? (
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))",
            gap: 16,
          }}>
            {studentAvailableExams.map((exam) => (
              <div
                key={exam.id}
                style={{
                  padding: 20,
                  border: "1px solid #E2E8F0",
                  borderRadius: 8,
                  transition: "all 0.2s",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = "#4A90E2";
                  e.currentTarget.style.boxShadow = "0 4px 12px rgba(0,0,0,0.06)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = "#E2E8F0";
                  e.currentTarget.style.boxShadow = "none";
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 600, color: "#1A202C" }}>{exam.title}</div>
                    <div style={{ fontSize: 13, color: "#718096", marginTop: 2 }}>{exam.subject}</div>
                  </div>
                  <span style={{
                    padding: "3px 10px",
                    borderRadius: 12,
                    fontSize: 11,
                    fontWeight: 600,
                    background: "#EBF4FF",
                    color: "#4A90E2",
                    textTransform: "capitalize",
                  }}>
                    {exam.exam_type}
                  </span>
                </div>
                <div style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontSize: 12,
                  color: "#718096",
                  marginBottom: 16,
                }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><Clock size={13} /> {exam.duration_minutes} mins</span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><BarChart3 size={13} /> {exam.total_marks} marks</span>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 16 }}>
                  <div>
                    <div style={{ fontSize: 10, color: "#718096", textTransform: "uppercase", fontWeight: 600, marginBottom: 3 }}>Starts</div>
                    <div style={{ fontSize: 12, fontWeight: 600, color: "#1A202C" }}>{formatDateTime(exam.start_time)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 10, color: "#718096", textTransform: "uppercase", fontWeight: 600, marginBottom: 3 }}>Ends</div>
                    <div style={{ fontSize: 12, fontWeight: 600, color: "#1A202C" }}>{formatDateTime(exam.end_time)}</div>
                  </div>
                </div>
                <Link
                  to={`/exam/${exam.id}`}
                  style={{
                    display: "block",
                    textAlign: "center",
                    padding: "10px 16px",
                    borderRadius: 6,
                    background: "#4A90E2",
                    color: "#FFFFFF",
                    fontSize: 14,
                    fontWeight: 600,
                    textDecoration: "none",
                    transition: "background 0.2s",
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.background = "#2C5F8A"}
                  onMouseLeave={(e) => e.currentTarget.style.background = "#4A90E2"}
                >
                    {new Date(exam.start_time).getTime() > Date.now() ? "Join Lobby" : "Start Exam"}
                </Link>
              </div>
            ))}
            {studentAssignments
              .filter((assignment) => assignment.state === "not_started" || assignment.state === "draft")
              .map((assignment) => (
                <div key={assignment.id} style={{ padding: 20, border: "1px solid #E2E8F0", borderRadius: 8, background: "#FFFFFF" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                    <div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: "#1A202C" }}>{assignment.title}</div>
                      <div style={{ fontSize: 13, color: "#718096", marginTop: 2 }}>Assignment</div>
                    </div>
                    <span style={{ padding: "3px 10px", borderRadius: 12, fontSize: 11, fontWeight: 600, background: "#EBF4FF", color: "#4A90E2" }}>Assignment</span>
                  </div>
                  <div style={{ fontSize: 12, color: "#718096", marginBottom: 16 }}>{assignment.total_marks} marks</div>
                  <Link to={`/assignments/${assignment.id}`} style={{ display: "block", textAlign: "center", padding: "10px 16px", borderRadius: 6, background: "#4A90E2", color: "#FFFFFF", fontSize: 14, fontWeight: 600, textDecoration: "none" }}>
                    Open Assignment
                  </Link>
                </div>
              ))}
          </div>
        ) : (
          <div style={{ minHeight: 220, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: "#718096", fontSize: 14 }}>
            <div style={{ width: 52, height: 52, borderRadius: 8, background: "#FFFFFF", border: "1px solid #E2E8F0", display: "flex", alignItems: "center", justifyContent: "center", color: "#4A90E2", marginBottom: 14, boxShadow: "0 4px 12px rgba(26,32,44,0.04)" }}>
              <Inbox size={22} />
            </div>
            <span>No active exams available to attempt.</span>
          </div>
        )}
      </div>

      <div style={{
        background: "#FFFFFF",
        border: "1px solid #E2E8F0",
        borderRadius: 8,
        boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
        padding: "20px 24px",
        marginTop: 28,
      }}>
        <div style={{ marginBottom: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: "#1A202C", margin: 0 }}>Previous Records</h3>
            <Link to="/results" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600, color: "#4A90E2", textDecoration: "none" }}>View All <ChevronRight size={14} /></Link>
          </div>
          <p style={{ margin: "12px 0 0", color: "#718096", fontSize: 13 }}>A record of your completed assessments</p>
        </div>
        
        {mySubmissionsLoading ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {[1, 2].map((i) => (
              <div key={i} style={{ height: 48, borderRadius: 8 }} className="skeleton" />
            ))}
          </div>
        ) : mySubmissions.length > 0 ? (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left", padding: "10px 12px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", color: "#718096", background: "#F7F8FC", borderBottom: "1px solid #E2E8F0" }}>Exam</th>
                  <th style={{ textAlign: "left", padding: "10px 12px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", color: "#718096", background: "#F7F8FC", borderBottom: "1px solid #E2E8F0" }}>Date</th>
                  <th style={{ textAlign: "left", padding: "10px 12px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", color: "#718096", background: "#F7F8FC", borderBottom: "1px solid #E2E8F0" }}>Status</th>
                  <th style={{ textAlign: "left", padding: "10px 12px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", color: "#718096", background: "#F7F8FC", borderBottom: "1px solid #E2E8F0" }}>Score</th>
                  <th style={{ textAlign: "right", padding: "10px 12px", borderBottom: "1px solid #E2E8F0" }}></th>
                </tr>
              </thead>
              <tbody>
                {mySubmissions.slice(0, 5).map((sub) => (
                  <tr key={sub.id} style={{ transition: "background 0.15s" }} onMouseEnter={(e) => e.currentTarget.style.background = "#F7F8FC"} onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                    <td style={{ padding: "12px", fontSize: 13, fontWeight: 600, color: "#1A202C", borderBottom: "1px solid #E2E8F0" }}>{sub.exam?.title}</td>
                    <td style={{ padding: "12px", fontSize: 13, color: "#4A5568", borderBottom: "1px solid #E2E8F0" }}>{new Date(sub.started_at).toLocaleDateString()}</td>
                    <td style={{ padding: "12px", borderBottom: "1px solid #E2E8F0" }}>
                      <SubmissionStatusBadge status={sub.status} />
                    </td>
                    <td style={{ padding: "12px", fontSize: 14, fontWeight: 700, color: "#1A202C", borderBottom: "1px solid #E2E8F0" }}>
                      {sub.total_score !== null ? `${sub.total_score} / ${sub.exam?.total_marks}` : "—"}
                    </td>
                    <td style={{ padding: "12px", borderBottom: "1px solid #E2E8F0", textAlign: "right" }}>
                      <Link to={`/results/${sub.exam_id}`} style={{ textDecoration: "none", color: "#4A90E2", fontSize: 13, fontWeight: 600 }}>Feedback →</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ minHeight: 220, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: "#718096", fontSize: 14 }}>
            <div style={{ width: 52, height: 52, borderRadius: 8, background: "#FFFFFF", border: "1px solid #E2E8F0", display: "flex", alignItems: "center", justifyContent: "center", color: "#4A90E2", marginBottom: 14, boxShadow: "0 4px 12px rgba(26,32,44,0.04)" }}>
              <FolderOpen size={22} />
            </div>
            <span>No previous records found.</span>
          </div>
        )}
      </div>

      {studyDeck && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Study ${studyDeck.title}`}
          style={{ position: "fixed", inset: 0, zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: 20, background: "rgba(26, 32, 44, 0.48)" }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setStudyDeck(null);
          }}
        >
          <div style={{ width: "min(560px, 100%)", background: "#FFFFFF", borderRadius: 10, boxShadow: "0 24px 60px rgba(26,32,44,0.24)", padding: 20 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700, color: "#1A202C" }}>{studyDeck.title}</div>
                <div style={{ marginTop: 3, fontSize: 12, color: "#718096" }}>Card {cardIndex + 1} of {studyDeck.cards.length}</div>
              </div>
              <button type="button" aria-label="Close study mode" onClick={() => setStudyDeck(null)} style={{ width: 34, height: 34, display: "inline-flex", alignItems: "center", justifyContent: "center", border: 0, borderRadius: 6, background: "#F7F8FC", color: "#4A5568", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setCardFlipped((flipped) => !flipped)}
              style={{ width: "100%", minHeight: 260, border: "1px solid #4A90E2", borderRadius: 8, background: cardFlipped ? "#EBF4FF" : "#FFFFFF", color: "#1A202C", cursor: "pointer", padding: 28, textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", boxShadow: "0 8px 24px rgba(74,144,226,0.10)" }}
            >
              <span style={{ marginBottom: 14, color: "#4A90E2", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>{cardFlipped ? "Answer" : "Question"}</span>
              <span style={{ maxWidth: 450, fontSize: 18, lineHeight: 1.55, fontWeight: 600 }}>
                {cardFlipped ? studyDeck.cards[cardIndex].answer : studyDeck.cards[cardIndex].question}
              </span>
              <span style={{ marginTop: 18, color: "#718096", fontSize: 12 }}>Click to {cardFlipped ? "see question" : "reveal answer"}</span>
            </button>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 16 }}>
              <button type="button" onClick={() => moveCard(-1)} style={{ display: "inline-flex", alignItems: "center", gap: 6, border: "1px solid #E2E8F0", borderRadius: 6, background: "#FFFFFF", color: "#4A5568", padding: "9px 12px", cursor: "pointer", fontSize: 13 }}>
                <ChevronLeft size={16} /> Previous
              </button>
              <button type="button" onClick={() => moveCard(1)} style={{ display: "inline-flex", alignItems: "center", gap: 6, border: 0, borderRadius: 6, background: "#4A90E2", color: "#FFFFFF", padding: "9px 12px", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>
                Next <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default StudentDashboard;
