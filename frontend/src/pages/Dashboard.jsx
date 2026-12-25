import { useApp } from "../hooks/useApp";
import TeacherDashboard from "./TeacherDashboard";
import StudentDashboard from "./StudentDashboard";

const Dashboard = () => {
  const { user, isTeacher, isStudent } = useApp();

  return (
    <div>
      <div style={{
        position: "relative",
        overflow: "hidden",
        marginBottom: 24,
        padding: "28px 32px",
        minHeight: 180,
        background: "#FFFFFF",
        border: "1px solid #E2E8F0",
        borderRadius: 8,
        boxShadow: "0 1px 3px rgba(26,32,44,0.05)",
      }}>
        <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 4, background: "#4A90E2" }} />
        <p style={{ margin: "4px 0 16px", color: "#4A90E2", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
          {isTeacher ? "Teacher workspace" : "Student workspace"}
        </p>
        <h1 style={{ margin: 0, maxWidth: 470, fontSize: 46, lineHeight: 1.12, fontWeight: 800, color: "#1A202C", letterSpacing: 0 }}>
          Welcome back,<br />
          <span style={{ color: "#3B82F6" }}>{user?.full_name}</span>
        </h1>
        <p style={{ margin: "12px 0 0", color: "#718096", fontSize: 13 }}>
          Here is an overview of your platform activity.
        </p>
      </div>

      {isTeacher && <TeacherDashboard />}
      {isStudent && <StudentDashboard />}
    </div>
  );
};

export default Dashboard;
