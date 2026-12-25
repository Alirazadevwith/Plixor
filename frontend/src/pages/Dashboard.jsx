import { useApp } from "../hooks/useApp";
import TeacherDashboard from "./TeacherDashboard";
import StudentDashboard from "./StudentDashboard";
import { Badge, Card } from "../components/ui";

const Dashboard = () => {
  const { user, isTeacher, isStudent } = useApp();

  return (
    <div className="space-y-6">
      <Card padding="lg" className="relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="max-w-2xl">
            <Badge tone={isTeacher ? "info" : "success"} className="mb-3">
              {isTeacher ? "Teacher workspace" : "Student workspace"}
            </Badge>
            <h1
              className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--color-text)] leading-tight m-0"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Welcome back,{" "}
              <span className="text-[var(--color-primary)]">
                {user?.full_name}
              </span>
            </h1>
            <p className="text-sm sm:text-base text-[var(--color-text-secondary)] mt-2 mb-0 leading-relaxed">
              {isTeacher
                ? "Monitor active assessments, review submissions, and track section performance."
                : "Stay on top of upcoming exams, submit assignments, and review your feedback."}
            </p>
          </div>
        </div>
      </Card>

      {isTeacher && <TeacherDashboard />}
      {isStudent && <StudentDashboard />}
    </div>
  );
};

export default Dashboard;
