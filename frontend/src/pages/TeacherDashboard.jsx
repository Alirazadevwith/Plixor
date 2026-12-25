import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import api from "../api/api";
import { formatDateTime } from "../lib/dates";
import { FileText, Users, ChevronRight, Pencil, BarChart3, TrendingUp, ArrowRight } from "lucide-react";
import SubmissionStatusBadge from "../components/SubmissionStatusBadge";

const examStatusStyles = {
  draft: { background: "#FFFFF0", color: "#D69E2E", label: "Draft" },
  active: { background: "#EBF4FF", color: "#4A90E2", label: "Active" },
  completed: { background: "#F0FFF4", color: "#38A169", label: "Completed" },
  evaluated: { background: "#F0FFF4", color: "#38A169", label: "Evaluated" },
};

const StatValue = ({ label, value, loading, first = false, centered = false }) => (
  <div style={{
    flex: 1,
    minWidth: 0,
    paddingLeft: first ? 0 : 16,
    borderLeft: first ? "none" : "1px solid #E2E8F0",
    textAlign: centered ? "center" : "left",
  }}>
    <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: "#718096", lineHeight: 1.4, marginBottom: 5 }}>
      {label}
    </div>
    <div style={{ fontSize: 26, lineHeight: 1, fontWeight: 700, color: "#1A202C" }}>
      {loading ? <div style={{ width: 34, height: 22, borderRadius: 4, margin: centered ? "0 auto" : 0 }} className="skeleton" /> : value}
    </div>
  </div>
);

const TeacherDashboard = () => {
  const navigate = useNavigate();

  const { data: sections = [], isLoading: sectionsLoading } = useQuery({
    queryKey: ["sections"],
    queryFn: async () => {
      const res = await api.get("/sections");
      return res.data;
    },
  });

  const { data: exams = [], isLoading: examsLoading } = useQuery({
    queryKey: ["exams"],
    queryFn: async () => {
      const res = await api.get("/exams");
      return res.data;
    },
    refetchInterval: 15000,
  });

  const activeCount = exams.filter((e) => e.status === "active").length;
  const pendingCount = exams.filter((e) => e.status === "draft").length;
  const evaluatedCount = exams.filter((e) => e.status === "evaluated").length;

  const { data: evaluationQueue = [], isLoading: queueLoading } = useQuery({
    queryKey: ["teacher-evaluation-queue", exams.map((exam) => exam.id).join(",")],
    queryFn: async () => {
      const response = await api.get("/submissions/queue");
      return response.data;
    },
    enabled: exams.length > 0,
  });

  const recentExams = [...exams]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 5);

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
            <FileText size={17} />
            <h3 style={{ margin: 0, color: "#1A202C", fontSize: 12, fontWeight: 700 }}>Exams</h3>
          </div>
          <div style={{ display: "flex", alignItems: "center" }}>
            <StatValue label="Active" value={activeCount} loading={examsLoading} first />
            <StatValue label="Drafts" value={pendingCount} loading={examsLoading} />
            <StatValue label="Evaluated" value={evaluatedCount} loading={examsLoading} />
          </div>
        </section>
        <section style={{ padding: "17px 20px", background: "#FFFFFF" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14, color: "#8B5CF6" }}>
            <Users size={17} />
            <h3 style={{ margin: 0, color: "#1A202C", fontSize: 12, fontWeight: 700 }}>Sections</h3>
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "0 12px 6px" }}>
            <StatValue label="Active sections" value={sections.length} loading={sectionsLoading} first centered />
          </div>
        </section>
      </div>

      <div style={{
        background: "#FFFFFF",
        border: "1px solid #E2E8F0",
        borderRadius: 10,
        boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
        overflow: "hidden",
        marginBottom: 28,
      }}>
        <div style={{ padding: "24px 28px", borderBottom: "1px solid #E2E8F0" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <h3 style={{ fontSize: 20, fontWeight: 700, color: "#1A202C", margin: 0 }}>Evaluation queue</h3>
            <Link to="/submissions" style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#4A90E2", fontSize: 13, fontWeight: 600, textDecoration: "none" }}>
              View submissions <ChevronRight size={16} />
            </Link>
          </div>
          <p style={{ margin: "8px 0 0", color: "#718096", fontSize: 14 }}>Answer sheets waiting for your review</p>
        </div>

        {queueLoading ? (
          <div style={{ padding: 28 }}><div className="skeleton" style={{ height: 120, borderRadius: 8 }} /></div>
        ) : evaluationQueue.length > 0 ? (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  {["Student", "Assessment", "Submitted", "Status", ""].map((heading) => (
                    <th key={heading} style={{ textAlign: "left", padding: "14px 28px", fontSize: 12, fontWeight: 700, color: "#1A202C", borderBottom: "1px solid #E2E8F0", background: "#FFFFFF" }}>{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {evaluationQueue.slice(0, 5).map((submission) => (
                  <tr key={submission.id}>
                    <td style={{ padding: "14px 28px", fontSize: 14, fontWeight: 600, color: "#1A202C", borderBottom: "1px solid #E2E8F0" }}>{submission.student?.user?.full_name || "Student"}</td>
                    <td style={{ padding: "14px 28px", fontSize: 13, color: "#718096", borderBottom: "1px solid #E2E8F0" }}>{submission.exam?.title}</td>
                    <td style={{ padding: "14px 28px", fontSize: 13, color: "#1A202C", borderBottom: "1px solid #E2E8F0" }}>{submission.submitted_at ? new Date(submission.submitted_at).toLocaleDateString() : "—"}</td>
                    <td style={{ padding: "14px 28px", borderBottom: "1px solid #E2E8F0" }}>
                      <SubmissionStatusBadge status={submission.status} />
                    </td>
                    <td style={{ padding: "14px 28px", borderBottom: "1px solid #E2E8F0", textAlign: "right" }}>
                      <button type="button" onClick={() => navigate(`/results/${submission.exam_id}?submission=${submission.id}`)} style={{ border: 0, borderRadius: 6, background: "#EBF4FF", color: "#4A90E2", padding: "7px 12px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>Review</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ minHeight: 150, display: "flex", alignItems: "center", justifyContent: "center", color: "#718096", fontSize: 14 }}>No submissions waiting for review.</div>
        )}
      </div>

      <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 8, overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, padding: "16px 20px", borderBottom: "1px solid #E2E8F0" }}>
          <div>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: "#1A202C", margin: 0 }}>Exams</h3>
            <p style={{ margin: "4px 0 0", color: "#718096", fontSize: 12 }}>Recently created assessments</p>
          </div>
          <Link to="/exams" style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "#2F67D8", fontSize: 12, fontWeight: 600, textDecoration: "none", whiteSpace: "nowrap" }}>All exams <ChevronRight size={15} /></Link>
        </div>
        {examsLoading ? (
          <div style={{ padding: "12px 20px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12 }}>
                {[0, 1].map((item) => <div key={item} className="skeleton" style={{ height: 238, borderRadius: 8 }} />)}
              </div>
          </div>
        ) : recentExams.length > 0 ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12, padding: "16px 20px" }}>
              {recentExams.slice(0, 2).map((exam) => {
                const statusStyle = examStatusStyles[exam.status] || examStatusStyles.draft;
                return (
                  <article
                    key={exam.id}
                    style={{ minWidth: 0, minHeight: 238, padding: 16, border: "1px solid #E2E8F0", borderRadius: 8, background: "#FFFFFF", display: "flex", flexDirection: "column", justifyContent: "space-between", transition: "box-shadow 0.2s, border-color 0.2s" }}
                    onMouseEnter={(event) => { event.currentTarget.style.boxShadow = "0 4px 12px rgba(0,0,0,0.07)"; event.currentTarget.style.borderColor = "#CBD5E1"; }}
                    onMouseLeave={(event) => { event.currentTarget.style.boxShadow = "none"; event.currentTarget.style.borderColor = "#E2E8F0"; }}
                  >
                    <div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                        <span style={{ padding: "3px 9px", borderRadius: 12, fontSize: 10, fontWeight: 600, background: statusStyle.background, color: statusStyle.color }}>{statusStyle.label}</span>
                        <span style={{ fontSize: 10, fontWeight: 600, color: "#718096", textTransform: "uppercase" }}>{exam.exam_type}</span>
                      </div>
                      <Link to="/exams" style={{ display: "block", color: "#1A202C", fontSize: 16, fontWeight: 700, textDecoration: "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{exam.title}</Link>
                      <p style={{ margin: "4px 0 14px", color: "#718096", fontSize: 12 }}>{exam.subject}</p>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, borderTop: "1px solid #E2E8F0", paddingTop: 12 }}>
                        <div>
                          <div style={{ fontSize: 10, color: "#718096", textTransform: "uppercase", fontWeight: 600, marginBottom: 3 }}>Duration</div>
                          <div style={{ fontSize: 13, fontWeight: 700, color: "#1A202C" }}>{exam.duration_minutes} min</div>
                        </div>
                        <div>
                          <div style={{ fontSize: 10, color: "#718096", textTransform: "uppercase", fontWeight: 600, marginBottom: 3 }}>Marks</div>
                          <div style={{ fontSize: 13, fontWeight: 700, color: "#1A202C" }}>{exam.total_marks}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: 10, color: "#718096", textTransform: "uppercase", fontWeight: 600, marginBottom: 3 }}>Starts</div>
                          <div style={{ fontSize: 12, fontWeight: 600, color: "#1A202C" }}>{formatDateTime(exam.start_time)}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: 10, color: "#718096", textTransform: "uppercase", fontWeight: 600, marginBottom: 3 }}>Ends</div>
                          <div style={{ fontSize: 12, fontWeight: 600, color: "#1A202C" }}>{formatDateTime(exam.end_time)}</div>
                        </div>
                      </div>
                    </div>
                    {exam.status === "draft" ? (
                      <Link to="/exams" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, marginTop: 14, padding: "9px 10px", border: "1px solid #D5E4F7", borderRadius: 6, color: "#2F67D8", fontSize: 11, fontWeight: 600, textDecoration: "none" }}>
                        <Pencil size={13} /> Build Questions <ArrowRight size={13} />
                      </Link>
                    ) : (
                      <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
                        <Link to={`/results/${exam.id}`} style={{ flex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5, padding: "9px 6px", border: "1px solid #D5E4F7", borderRadius: 6, color: "#2F67D8", fontSize: 10, fontWeight: 600, textDecoration: "none", whiteSpace: "nowrap" }}>
                          <BarChart3 size={13} /> Submissions
                        </Link>
                        <Link to={`/analytics/${exam.id}`} style={{ flex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5, padding: "9px 6px", border: "1px solid #E7DDF8", borderRadius: 6, color: "#7650B5", fontSize: 10, fontWeight: 600, textDecoration: "none", whiteSpace: "nowrap" }}>
                          <TrendingUp size={13} /> Analytics
                        </Link>
                      </div>
                    )}
                  </article>
                );
              })}
          </div>
        ) : (
          <div style={{ minHeight: 112, display: "flex", alignItems: "center", justifyContent: "center", gap: 10, color: "#718096", fontSize: 13 }}>
            <FileText size={18} color="#8A9AB0" />
            <span>No exams created yet.</span>
            <Link to="/exams" style={{ color: "#2F67D8", fontSize: 12, fontWeight: 600, textDecoration: "none" }}>Create exam</Link>
          </div>
        )}
      </div>
    </>
  );
};

export default TeacherDashboard;
