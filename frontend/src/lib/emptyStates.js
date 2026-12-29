import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  FileText,
  FolderOpen,
  GraduationCap,
  Inbox,
  Layers3,
  ListChecks,
  NotebookPen,
  SearchX,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";

export const EMPTY_STATES = {
  noSection: {
    icon: UserPlus,
    title: "You're not in a section yet",
    description:
      "Ask your teacher to add your email address to their section. Your exams, assignments and results will then appear here.",
    actionLabel: "Check again",
  },
  teacherExams: {
    icon: FileText,
    title: "No examinations yet",
    description:
      "Create your first exam to author questions, attach rubrics, and schedule sessions.",
    actionLabel: "New exam",
  },
  studentExams: {
    icon: FileText,
    title: "No examinations yet",
    description: "Exams published to your section will appear here.",
  },
  dashboardExams: {
    icon: FileText,
    title: "No exams created yet",
    description:
      "Create your first examination to start adding questions and rubrics.",
    actionLabel: "Create exam",
  },
  evaluationQueue: {
    icon: ClipboardCheck,
    title: "All caught up",
    description: "No submissions are currently waiting for your review.",
  },
  questions: {
    icon: ClipboardList,
    title: "No questions yet",
    description:
      "Add a question using the panel on the right, or generate a draft set with AI.",
  },
  teacherAssignments: {
    icon: NotebookPen,
    title: "No assignments yet",
    description:
      "Create an assignment to collect documents and evaluate work with a rubric.",
    actionLabel: "New assignment",
  },
  studentAssignments: {
    icon: NotebookPen,
    title: "Nothing due right now",
    description: "Published assignments for your sections will appear here.",
  },
  rubric: {
    icon: ListChecks,
    title: "No rubric yet",
    description:
      "Add the criteria you want marked, or let AI draft them from your instructions.",
    actionLabel: "Add criterion",
  },
  roster: {
    icon: Users,
    title: "No students in this section",
    description:
      "Once students join the section, their submissions will be tracked here.",
    actionLabel: "Go to sections",
  },
  activeAssessments: {
    icon: Inbox,
    title: "No active assessments",
    description:
      "When your instructor publishes an exam or assignment, it will appear here.",
  },
  submissionHistory: {
    icon: FolderOpen,
    title: "No previous records yet",
    description:
      "Your submitted exams and feedback will appear here once completed.",
  },
  myResults: {
    icon: Award,
    title: "No submissions recorded yet",
    description:
      "Complete an exam or assignment to view your grades and AI feedback here.",
    actionLabel: "View my exams",
  },
  examSubmissions: {
    icon: FileText,
    title: "No submissions yet",
    description:
      "Student submissions will appear here once they finish this exam.",
  },
  classPerformance: {
    icon: BarChart3,
    title: "No assessments created yet",
    description:
      "Class performance metrics will appear here once you create exams or assignments.",
    actionLabel: "Create exam",
  },
  resultsDenied: {
    icon: ShieldAlert,
    title: "Access denied",
    description: "You must be signed in as a student or teacher to view results.",
  },
  sections: {
    icon: Users,
    title: "No sections yet",
    description:
      "Create your first classroom section to enroll students and assign assessments.",
    actionLabel: "Create Section",
  },
  sectionStudents: {
    icon: Users,
    title: "No students enrolled",
    description:
      "Use Add Student or import a CSV roster to populate this section.",
    actionLabel: "Add Student",
  },
  flashcardDecks: {
    icon: Layers3,
    title: "Create your first study deck",
    description:
      "Upload your notes as a PDF, Word or text file with at least 20 words, and AI will turn them into flashcards.",
    actionLabel: "Upload notes",
  },
  suspiciousEvents: {
    icon: ShieldCheck,
    title: "No suspicious events recorded",
    description: "All student sessions completed with clean proctoring status.",
  },
  selectStudent: {
    icon: AlertTriangle,
    title: "Select a student",
    description:
      "Choose a flagged student from the audit log table to inspect their incident timeline.",
  },
  adminUsers: {
    icon: SearchX,
    title: "No matching users",
    description: "Try a different name or email, or show all roles.",
    actionLabel: "Clear filters",
  },
  gradingQueue: {
    icon: CheckCircle2,
    title: "Queue is clear",
    description: "No failed or flagged submissions require attention right now.",
  },
  violations: {
    icon: ShieldCheck,
    title: "No violations recorded",
    description: "All exams currently show clean proctoring status.",
  },
  platformAnalytics: {
    icon: BarChart3,
    title: "No analytics yet",
    description:
      "Scores and pass rates appear once teachers create exams or assignments.",
  },
  platformSections: {
    icon: GraduationCap,
    title: "No sections yet",
    description: "Sections created by teachers will be listed here.",
  },
  platformExams: {
    icon: FileText,
    title: "No exams yet",
    description: "Exams created by teachers will be listed here.",
  },
  platformAssignments: {
    icon: NotebookPen,
    title: "No assignments yet",
    description: "Assignments created by teachers will be listed here.",
  },
};
