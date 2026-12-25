import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import {
  FileText,
  Users,
  ChevronRight,
  Pencil,
  BarChart3,
  TrendingUp,
  ArrowRight,
  ClipboardCheck,
  CheckCircle2,
  FileEdit,
} from "lucide-react";
import api from "../api/api";
import { formatDateTime } from "../lib/dates";
import SubmissionStatusBadge from "../components/SubmissionStatusBadge";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  SkeletonGrid,
  SkeletonRows,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui";

const EXAM_STATUS = {
  draft: { tone: "warning", label: "Draft" },
  active: { tone: "primary", label: "Active" },
  completed: { tone: "success", label: "Completed" },
  evaluated: { tone: "success", label: "Evaluated" },
};

const KpiCard = ({ label, value, icon: Icon, loading, tone = "primary" }) => {
  const iconTone =
    tone === "success"
      ? "bg-[var(--color-success-soft)] text-[var(--color-success)]"
      : tone === "warning"
        ? "bg-[var(--color-warning-soft)] text-[var(--color-warning)]"
        : tone === "info"
          ? "bg-[var(--color-info-soft)] text-[var(--color-info)]"
          : "bg-[var(--color-primary-soft)] text-[var(--color-primary)]";

  return (
    <Card padding="sm" className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <div className="text-xs font-semibold text-[var(--color-text-muted)] mb-1">
          {label}
        </div>
        <div
          className="text-2xl sm:text-3xl font-extrabold text-[var(--color-text)] tabular-nums leading-none"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {loading ? (
            <div className="h-7 w-12 rounded-[var(--radius-xs)] skeleton" />
          ) : (
            value
          )}
        </div>
      </div>
      <div
        className={`w-11 h-11 rounded-[var(--radius-md)] flex items-center justify-center shrink-0 ${iconTone}`}
      >
        <Icon size={20} />
      </div>
    </Card>
  );
};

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
    queryKey: [
      "teacher-evaluation-queue",
      exams.map((exam) => exam.id).join(","),
    ],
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
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Active exams"
          value={activeCount}
          icon={FileText}
          loading={examsLoading}
          tone="primary"
        />
        <KpiCard
          label="Draft exams"
          value={pendingCount}
          icon={FileEdit}
          loading={examsLoading}
          tone="warning"
        />
        <KpiCard
          label="Evaluated exams"
          value={evaluatedCount}
          icon={CheckCircle2}
          loading={examsLoading}
          tone="success"
        />
        <KpiCard
          label="Active sections"
          value={sections.length}
          icon={Users}
          loading={sectionsLoading}
          tone="info"
        />
      </div>

      <Card padding="none">
        <CardHeader>
          <div>
            <CardTitle>Evaluation queue</CardTitle>
            <CardDescription>Answer sheets waiting for your review</CardDescription>
          </div>
          <Link to="/submissions">
            <Button variant="ghost" size="sm">
              View submissions
              <ChevronRight size={15} />
            </Button>
          </Link>
        </CardHeader>
        <CardContent>
          {queueLoading ? (
            <SkeletonRows count={3} height={48} />
          ) : evaluationQueue.length > 0 ? (
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeader>Student</TableHeader>
                  <TableHeader>Assessment</TableHeader>
                  <TableHeader>Submitted</TableHeader>
                  <TableHeader>Status</TableHeader>
                  <TableHeader align="right">Action</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {evaluationQueue.slice(0, 5).map((submission) => (
                  <TableRow key={submission.id}>
                    <TableCell className="font-semibold">
                      {submission.student?.user?.full_name || "Student"}
                    </TableCell>
                    <TableCell className="text-[var(--color-text-secondary)]">
                      {submission.exam?.title}
                    </TableCell>
                    <TableCell numeric className="text-[var(--color-text-secondary)]">
                      {submission.submitted_at
                        ? new Date(submission.submitted_at).toLocaleDateString()
                        : "—"}
                    </TableCell>
                    <TableCell>
                      <SubmissionStatusBadge status={submission.status} />
                    </TableCell>
                    <TableCell align="right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          navigate(
                            `/results/${submission.exam_id}?submission=${submission.id}`
                          )
                        }
                      >
                        Review
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <EmptyState
              icon={ClipboardCheck}
              title="All caught up"
              description="No submissions are currently waiting for your review."
            />
          )}
        </CardContent>
      </Card>

      <Card padding="none">
        <CardHeader>
          <div>
            <CardTitle>Recent exams</CardTitle>
            <CardDescription>Recently created assessments</CardDescription>
          </div>
          <Link to="/exams">
            <Button variant="ghost" size="sm">
              All exams
              <ChevronRight size={15} />
            </Button>
          </Link>
        </CardHeader>
        <CardContent>
          {examsLoading ? (
            <SkeletonGrid count={2} height={220} />
          ) : recentExams.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {recentExams.slice(0, 2).map((exam) => {
                const statusInfo = EXAM_STATUS[exam.status] || EXAM_STATUS.draft;
                return (
                  <Card
                    key={exam.id}
                    interactive
                    className="flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
                        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                          {exam.exam_type}
                        </span>
                      </div>
                      <Link
                        to="/exams"
                        className="block text-base font-bold text-[var(--color-text)] hover:text-[var(--color-primary)] transition-colors truncate"
                        style={{ fontFamily: "var(--font-display)" }}
                      >
                        {exam.title}
                      </Link>
                      <p className="text-xs text-[var(--color-text-muted)] mt-1 mb-0">
                        {exam.subject}
                      </p>

                      <div className="grid grid-cols-2 gap-3 border-t border-[var(--color-border)] pt-3.5 mt-4">
                        <div>
                          <div className="text-[11px] font-semibold uppercase text-[var(--color-text-muted)]">
                            Duration
                          </div>
                          <div className="text-sm font-bold text-[var(--color-text)] tabular-nums mt-0.5">
                            {exam.duration_minutes} min
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-semibold uppercase text-[var(--color-text-muted)]">
                            Marks
                          </div>
                          <div className="text-sm font-bold text-[var(--color-text)] tabular-nums mt-0.5">
                            {exam.total_marks}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-semibold uppercase text-[var(--color-text-muted)]">
                            Starts
                          </div>
                          <div className="text-xs font-semibold text-[var(--color-text-secondary)] tabular-nums mt-0.5">
                            {formatDateTime(exam.start_time)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-semibold uppercase text-[var(--color-text-muted)]">
                            Ends
                          </div>
                          <div className="text-xs font-semibold text-[var(--color-text-secondary)] tabular-nums mt-0.5">
                            {formatDateTime(exam.end_time)}
                          </div>
                        </div>
                      </div>
                    </div>

                    {exam.status === "draft" ? (
                      <Link to="/exams" className="w-full">
                        <Button variant="outline" size="sm" fullWidth>
                          <Pencil size={13} />
                          Build questions
                          <ArrowRight size={13} />
                        </Button>
                      </Link>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <Link to={`/results/${exam.id}`}>
                          <Button variant="outline" size="sm" fullWidth>
                            <BarChart3 size={13} />
                            Submissions
                          </Button>
                        </Link>
                        <Link to={`/analytics/${exam.id}`}>
                          <Button variant="secondary" size="sm" fullWidth>
                            <TrendingUp size={13} />
                            Analytics
                          </Button>
                        </Link>
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={FileText}
              title="No exams created yet"
              description="Create your first examination to start adding questions and rubrics."
              actionLabel="Create exam"
              onAction={() => navigate("/exams")}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default TeacherDashboard;
