import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  FileEdit,
  FileText,
  Plus,
  Search,
  Users,
} from "lucide-react";
import api from "../api/api";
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
  SkeletonRows,
} from "../components/ui";

const EXAM_STATUSES = [
  { value: "active", label: "Active", tone: "primary" },
  { value: "draft", label: "Draft", tone: "warning" },
  { value: "completed", label: "Completed", tone: "info" },
  { value: "evaluated", label: "Evaluated", tone: "success" },
];

const FILTERS = [
  { value: "all", label: "All" },
  ...EXAM_STATUSES,
];

const buildScoreBands = (exam, submissions) => {
  const totalMarks = Number(exam?.total_marks) || 0;
  const bands = Array.from({ length: 5 }, (_, index) => {
    const start = (totalMarks * index) / 5;
    const end = (totalMarks * (index + 1)) / 5;
    const lowerBound = Math.floor(start);
    const upperBound = index === 4 ? totalMarks : Math.ceil(end) - 1;

    return {
      label: `${lowerBound}–${upperBound}`,
      count: 0,
      lowerBound,
      upperBound,
    };
  });

  const scores = submissions
    .filter(
      (submission) =>
        submission.status === "evaluated" &&
        submission.total_score != null &&
        totalMarks > 0
    )
    .map((submission) => Number(submission.total_score));

  for (const score of scores) {
    const index = Math.min(
      bands.length - 1,
      Math.max(0, Math.floor((score / totalMarks) * bands.length))
    );
    bands[index].count += 1;
  }

  return {
    bands,
    scores,
    average: scores.length
      ? scores.reduce((sum, score) => sum + score, 0) / scores.length
      : 0,
    passRate: scores.length
      ? (scores.filter((score) => score >= totalMarks * 0.5).length / scores.length) * 100
      : 0,
  };
};

const TeacherDashboard = ({ user }) => {
  const navigate = useNavigate();
  const [examSearch, setExamSearch] = useState("");
  const [examFilter, setExamFilter] = useState("all");
  const [selectedDistributionExamId, setSelectedDistributionExamId] = useState(null);
  const [hoveredScoreBand, setHoveredScoreBand] = useState(null);

  const { data: sections = [], isLoading: sectionsLoading } = useQuery({
    queryKey: ["sections"],
    queryFn: async () => {
      const response = await api.get("/sections");
      return response.data;
    },
  });

  const { data: exams = [], isLoading: examsLoading } = useQuery({
    queryKey: ["exams"],
    queryFn: async () => {
      const response = await api.get("/exams");
      return response.data;
    },
    refetchInterval: 15000,
  });

  const { data: evaluationQueue = [], isLoading: queueLoading } = useQuery({
    queryKey: ["teacher-evaluation-queue"],
    queryFn: async () => {
      const response = await api.get("/submissions/queue");
      return response.data;
    },
    refetchInterval: 15000,
  });

  const distributionExams = [...exams]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 3);
  const selectedDistributionExam =
    distributionExams.find((exam) => exam.id === selectedDistributionExamId) ??
    distributionExams[0] ??
    null;

  const {
    data: distributionSubmissions = [],
    isLoading: distributionLoading,
    isError: distributionError,
  } = useQuery({
    queryKey: ["teacher-score-distribution", selectedDistributionExam?.id],
    queryFn: async () => {
      const response = await api.get(
        `/submissions/exam/${selectedDistributionExam.id}`
      );
      return response.data;
    },
    enabled: Boolean(selectedDistributionExam),
  });

  const scoreDistribution = useMemo(
    () => buildScoreBands(selectedDistributionExam, distributionSubmissions),
    [selectedDistributionExam, distributionSubmissions]
  );
  const highestBandCount = Math.max(
    ...scoreDistribution.bands.map((band) => band.count),
    1
  );

  const statusCounts = EXAM_STATUSES.map((status) => ({
    ...status,
    count: exams.filter((exam) => exam.status === status.value).length,
  }));
  const maxStatusCount = Math.max(...statusCounts.map((status) => status.count), 1);

  const filteredExams = useMemo(() => {
    const query = examSearch.trim().toLowerCase();
    return exams
      .filter((exam) => examFilter === "all" || exam.status === examFilter)
      .filter(
        (exam) =>
          !query ||
          exam.title.toLowerCase().includes(query) ||
          exam.subject.toLowerCase().includes(query)
      )
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }, [exams, examSearch, examFilter]);

  const firstName = user?.full_name?.trim().split(/\s+/)[0] || "there";

  const metrics = [
    {
      label: "Assessments",
      value: exams.length,
      detail: "Exams in your workspace",
      onClick: () => navigate("/exams"),
    },
    {
      label: "Evaluated",
      value: statusCounts.find((status) => status.value === "evaluated")?.count ?? 0,
      detail: "Ready to view in results",
      onClick: () => navigate("/results"),
    },
    {
      label: "Needs review",
      value: evaluationQueue.length,
      detail: evaluationQueue.length ? "Awaiting your sign-off" : "All caught up",
      onClick: () => navigate("/submissions"),
    },
    {
      label: "Sections",
      value: sections.length,
      detail: "Classes you manage",
      onClick: () => navigate("/sections"),
    },
  ];

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex items-center justify-between gap-3 sm:items-end">
        <div className="min-w-0">
          <h1
            className="m-0 truncate text-2xl leading-tight font-bold tracking-tight text-[var(--color-text)] sm:text-4xl"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Good morning, {firstName}
          </h1>
          <p className="mb-0 mt-1 hidden text-sm leading-relaxed text-[var(--color-text-secondary)] sm:block sm:mt-2 sm:text-base">
            Review assessment activity, support your students, and keep grading moving.
          </p>
        </div>
        <Link to="/exams" className="shrink-0">
          <Button
            size="sm"
            aria-label="New exam"
            title="New exam"
            className="btn-fx-static -mr-3 h-11 w-11 rounded-l-full rounded-r-none p-0 sm:-mr-6 lg:-mr-8"
          >
            <Plus size={18} />
          </Button>
        </Link>
      </div>

      <section
        aria-label="Workspace overview"
        className="grid grid-cols-4 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-card)] shadow-[var(--shadow-sm)]"
      >
        {metrics.map(({ label, value, detail, onClick }, index) => (
          <button
            key={label}
            type="button"
            onClick={onClick}
            className={`group min-w-0 p-5 text-left transition-colors hover:bg-[var(--color-surface-subtle)] ${
              index > 0 ? "border-l border-[var(--color-border)]" : ""
            }`}
          >
            <span className="block truncate text-xs font-semibold text-[var(--color-text-muted)]">
              {label}
            </span>
            <span
              className="mt-1 block text-3xl font-extrabold leading-none tabular-nums text-[var(--color-text)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {value}
            </span>
            <span className="mt-3 block truncate text-xs leading-snug text-[var(--color-text-muted)]">
              {detail}
            </span>
          </button>
        ))}
      </section>

      <div className="grid items-stretch gap-5 lg:grid-cols-12 lg:gap-6">
        <Card padding="md" className="flex flex-col lg:col-span-7 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>Score distribution</CardTitle>
              <CardDescription>
                {selectedDistributionExam
                  ? `${selectedDistributionExam.subject} · ${scoreDistribution.scores.length} evaluated submissions`
                  : "Scores grouped by mark range"}
              </CardDescription>
            </div>
            {distributionExams.length > 0 && (
              <div
                role="tablist"
                aria-label="Choose exam for score distribution"
                className="flex items-center gap-4 overflow-x-auto"
              >
                {distributionExams.map((exam, index) => {
                  const selected = exam.id === selectedDistributionExam?.id;
                  return (
                    <button
                      key={exam.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      title={exam.title}
                      onClick={() => {
                        setSelectedDistributionExamId(exam.id);
                        setHoveredScoreBand(null);
                      }}
                      className={`max-w-28 truncate border-b-2 pb-1 text-xs font-medium transition-colors ${
                        selected
                          ? "border-[var(--color-primary)] text-[var(--color-primary)]"
                          : "border-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                      }`}
                    >
                      {exam.title || `Exam ${index + 1}`}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {examsLoading ? (
            <div className="mt-8 space-y-4">
              <SkeletonRows count={4} height={34} />
            </div>
          ) : !selectedDistributionExam ? (
            <div className="flex flex-1 items-center justify-center py-10">
              <EmptyState
                icon={FileText}
                title="No exams yet"
                description="Create an exam to see its score distribution."
                actionLabel="Create exam"
                onAction={() => navigate("/exams")}
              />
            </div>
          ) : distributionError ? (
            <div role="alert" className="py-12 text-center text-sm text-[var(--color-danger)]">
              Score distribution could not be loaded. Please try again.
            </div>
          ) : distributionLoading ? (
            <div className="mt-8">
              <SkeletonRows count={5} height={38} />
            </div>
          ) : scoreDistribution.scores.length === 0 ? (
            <div className="flex flex-1 items-center justify-center py-12 text-center">
              <div>
                <p className="mb-1 text-sm font-semibold text-[var(--color-text)]">
                  No evaluated scores yet
                </p>
                <p className="m-0 text-xs text-[var(--color-text-muted)]">
                  Scores will appear here after submissions are evaluated.
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="relative mt-6 flex min-h-[250px] flex-1 flex-col pt-7">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-8 bottom-8 flex flex-col justify-between"
                >
                  {[0, 1, 2, 3].map((line) => (
                    <div
                      key={line}
                      className="border-t border-dashed border-[var(--color-border)]"
                    />
                  ))}
                </div>
                <div className="relative grid flex-1 grid-cols-5 items-end gap-3 sm:gap-6">
                  {scoreDistribution.bands.map((band, index) => {
                    const height = Math.max(
                      band.count ? 8 : 0,
                      (band.count / highestBandCount) * 100
                    );
                    const share = scoreDistribution.scores.length
                      ? Math.round(
                          (band.count / scoreDistribution.scores.length) * 100
                        )
                      : 0;
                    const isHovered = hoveredScoreBand === index;
                    const highestBandIndex = scoreDistribution.bands.findIndex(
                      (item) => item.count === highestBandCount && item.count > 0
                    );
                    const isHighestBand = index === highestBandIndex;
                    return (
                      <button
                        key={band.label}
                        type="button"
                        aria-label={`${band.count} students (${share}%) scored ${band.label} marks`}
                        aria-describedby={isHovered ? `score-band-tooltip-${index}` : undefined}
                        onMouseEnter={() => setHoveredScoreBand(index)}
                        onMouseLeave={() => setHoveredScoreBand(null)}
                        onFocus={() => setHoveredScoreBand(index)}
                        onBlur={() => setHoveredScoreBand(null)}
                        onClick={() => setHoveredScoreBand(index)}
                        className="group relative flex h-full min-w-0 cursor-pointer flex-col items-center justify-end gap-2 border-0 bg-transparent p-0 text-inherit"
                      >
                        {isHovered && (
                          <span
                            id={`score-band-tooltip-${index}`}
                            role="status"
                            className="pointer-events-none absolute left-1/2 top-0 z-20 -translate-x-1/2 -translate-y-full -mt-2 whitespace-nowrap rounded-[var(--radius-sm)] bg-[var(--color-text)] px-2.5 py-1.5 font-mono text-[10px] font-semibold text-[var(--color-card)] shadow-[var(--shadow-md)] sm:text-[11px]"
                          >
                            {band.count} students&nbsp; ({share}%)
                          </span>
                        )}
                        <span className="font-mono text-[11px] font-medium tabular-nums text-[var(--color-text-secondary)]">
                          {band.count}
                        </span>
                        <div className="flex h-40 w-full items-end justify-center sm:h-44">
                          <div
                            title={`${band.count} submission${band.count === 1 ? "" : "s"}`}
                            className={`w-full max-w-16 rounded-t-lg transition-[height,background-color] duration-300 ${
                              band.count && isHovered && !isHighestBand
                                ? "bg-[var(--color-primary-hover)]"
                                : band.count && isHighestBand
                                ? "bg-[var(--color-primary)]"
                                : band.count
                                ? "bg-[var(--color-border-strong)] group-hover:bg-[var(--color-primary-hover)]"
                                : "bg-[var(--color-border)]"
                            }`}
                            style={{ height: `${height}%` }}
                          />
                        </div>
                        <span className="whitespace-nowrap font-mono text-[10px] tabular-nums text-[var(--color-text-secondary)] sm:text-[11px]">
                          {band.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-4 text-xs">
                <span className="font-mono tabular-nums text-[var(--color-text-secondary)]">
                  Avg {scoreDistribution.average.toFixed(1)} / {selectedDistributionExam.total_marks}
                  {" · "}
                  {scoreDistribution.passRate.toFixed(0)}% pass
                </span>
                <Link
                  to={`/results/${selectedDistributionExam.id}`}
                  className="inline-flex items-center gap-1 font-semibold text-[var(--color-primary)] hover:underline"
                >
                  Full report <ArrowRight size={14} />
                </Link>
              </div>
            </>
          )}
        </Card>

        <div className="space-y-5 lg:col-span-5 lg:space-y-6">
          <Card padding="none" className="overflow-hidden">
            <CardHeader>
              <div>
                <CardTitle>Needs review</CardTitle>
                <CardDescription>Submissions waiting for your review</CardDescription>
              </div>
              <Link to="/submissions">
                <Button variant="ghost" size="sm">
                  Open queue <ChevronRight size={15} />
                </Button>
              </Link>
            </CardHeader>
            {queueLoading ? (
              <CardContent>
                <SkeletonRows count={3} height={48} />
              </CardContent>
            ) : evaluationQueue.length ? (
              <div className="divide-y divide-[var(--color-border)]">
                {evaluationQueue.slice(0, 4).map((submission) => (
                  <Link
                    key={submission.id}
                    to={`/results/${submission.exam_id}?submission=${submission.id}`}
                    className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-[var(--color-surface-subtle)] sm:px-6"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-[var(--color-text)]">
                        {submission.student?.user?.full_name || "Student"}
                      </span>
                      <span className="mt-1 block truncate text-xs text-[var(--color-text-muted)]">
                        {submission.exam?.title || "Assessment"}
                      </span>
                      {submission.warning_count > 0 && (
                        <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-[var(--color-danger)]">
                          <AlertTriangle size={12} />
                          {submission.warning_count} integrity flag
                          {submission.warning_count === 1 ? "" : "s"}
                        </span>
                      )}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <SubmissionStatusBadge status={submission.status} />
                      <ChevronRight
                        size={15}
                        className="text-[var(--color-text-muted)]"
                        aria-hidden="true"
                      />
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="px-5 py-8 text-center sm:px-6">
                <CheckCircle2
                  size={22}
                  className="mx-auto text-[var(--color-success)]"
                  aria-hidden="true"
                />
                <p className="mb-0 mt-2 text-sm font-semibold text-[var(--color-text)]">
                  All reviews complete
                </p>
                <p className="mb-0 mt-1 text-xs text-[var(--color-text-muted)]">
                  New submissions that need attention will appear here.
                </p>
              </div>
            )}
          </Card>

          <Card padding="none" className="overflow-hidden">
            <CardHeader>
              <div>
                <CardTitle>Sections</CardTitle>
                <CardDescription>Your classes and cohorts</CardDescription>
              </div>
              <Link to="/sections">
                <Button variant="ghost" size="sm">
                  Manage <ChevronRight size={15} />
                </Button>
              </Link>
            </CardHeader>
            {sectionsLoading ? (
              <CardContent>
                <SkeletonRows count={2} height={44} />
              </CardContent>
            ) : sections.length ? (
              <div className="divide-y divide-[var(--color-border)]">
                {sections.slice(0, 4).map((section) => (
                  <Link
                    key={section.id}
                    to="/sections"
                    className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-[var(--color-surface-subtle)] sm:px-6"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-[var(--color-text)]">
                        {section.name}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-[var(--color-text-muted)]">
                        {section.department} · {section.subject || "General"} · {section.semester}
                      </span>
                    </span>
                    <ChevronRight
                      size={15}
                      className="shrink-0 text-[var(--color-text-muted)]"
                      aria-hidden="true"
                    />
                  </Link>
                ))}
              </div>
            ) : (
              <div className="px-5 py-7 text-center sm:px-6">
                <Users
                  size={20}
                  className="mx-auto text-[var(--color-text-muted)]"
                  aria-hidden="true"
                />
                <p className="mb-0 mt-2 text-sm font-medium text-[var(--color-text)]">
                  No sections created
                </p>
                <Link
                  to="/sections"
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-primary)] hover:underline"
                >
                  Create a section <ArrowRight size={13} />
                </Link>
              </div>
            )}
          </Card>
        </div>
      </div>

      <Card padding="none" className="overflow-hidden">
        <CardHeader className="items-start">
          <div>
            <CardTitle>Examinations</CardTitle>
            <CardDescription>Search, filter, and open your assessments</CardDescription>
          </div>
          <Link to="/exams">
            <Button variant="ghost" size="sm">
              All exams <ChevronRight size={15} />
            </Button>
          </Link>
        </CardHeader>

        <div className="flex flex-col gap-3 border-b border-[var(--color-border)] px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <label className="relative block w-full lg:max-w-xs">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={examSearch}
              onChange={(event) => setExamSearch(event.target.value)}
              placeholder="Search exams..."
              aria-label="Search exams"
              className="h-10 w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-input-bg)] pl-9 pr-3 text-sm text-[var(--color-text)] outline-none transition focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary-soft)]"
            />
          </label>

          <div
            className="flex max-w-full gap-1 overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-1"
            aria-label="Filter examinations by status"
          >
            {FILTERS.map((filter) => {
              const selected = examFilter === filter.value;
              return (
                <button
                  key={filter.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setExamFilter(filter.value)}
                  className={`shrink-0 rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors ${
                    selected
                      ? "bg-[var(--color-card)] text-[var(--color-primary)] shadow-[var(--shadow-xs)]"
                      : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
                  }`}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>
        </div>

        {examsLoading ? (
          <div className="p-5 sm:p-6">
            <SkeletonRows count={4} height={48} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left text-sm">
              <thead className="bg-[var(--color-surface-subtle)]">
                <tr className="border-b border-[var(--color-border)]">
                  <th className="px-5 py-3 text-xs font-semibold text-[var(--color-text-muted)] sm:px-6">
                    Assessment
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold text-[var(--color-text-muted)]">
                    Status
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-[var(--color-text-muted)]">
                    Duration
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-[var(--color-text-muted)]">
                    Marks
                  </th>
                  <th className="px-5 py-3 text-right text-xs font-semibold text-[var(--color-text-muted)] sm:px-6">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {filteredExams.length ? (
                  filteredExams.map((exam) => {
                    const statusInfo =
                      EXAM_STATUSES.find((status) => status.value === exam.status) ??
                      EXAM_STATUSES[1];
                    const isDraft = exam.status === "draft";
                    const actionTo = isDraft ? "/exams" : `/results/${exam.id}`;
                    return (
                      <tr
                        key={exam.id}
                        className="transition-colors hover:bg-[var(--color-surface-subtle)]"
                      >
                        <td className="px-5 py-4 sm:px-6">
                          <Link
                            to={actionTo}
                            className="block font-semibold text-[var(--color-text)] hover:text-[var(--color-primary)]"
                          >
                            {exam.title}
                          </Link>
                          <span className="mt-1 block text-xs text-[var(--color-text-muted)]">
                            {exam.subject}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
                        </td>
                        <td className="px-4 py-4 text-right tabular-nums text-[var(--color-text-secondary)]">
                          {exam.duration_minutes} min
                        </td>
                        <td className="px-4 py-4 text-right tabular-nums text-[var(--color-text-secondary)]">
                          {exam.total_marks}
                        </td>
                        <td className="px-5 py-4 text-right sm:px-6">
                          <Link
                            to={actionTo}
                            className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-[var(--color-primary)] hover:underline"
                          >
                            {isDraft ? "Continue editing" : "View results"}
                            {isDraft ? <FileEdit size={13} /> : <ArrowRight size={13} />}
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-10 text-center text-sm text-[var(--color-text-muted)]"
                    >
                      {exams.length
                        ? "No exams match your search or selected status."
                        : "You haven't created any exams yet."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};

export default TeacherDashboard;
