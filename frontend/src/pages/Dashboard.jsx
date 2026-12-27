import { useApp } from "../hooks/useApp";
import TeacherDashboard from "./TeacherDashboard";
import StudentDashboard from "./StudentDashboard";

const Dashboard = () => {
  const { user, isTeacher, isStudent } = useApp();

  if (isTeacher) {
    return <TeacherDashboard user={user} />;
  }

  if (isStudent) {
    return <StudentDashboard user={user} />;
  }

  return null;
};

export default Dashboard;
