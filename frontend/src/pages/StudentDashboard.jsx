import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  BookOpen,
  Building2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  FolderOpen,
  Search,
  X,
} from "lucide-react";
import api from "../api/api";
import friendlyError, { isMissingStudentRecord } from "../lib/errors";
import SubmissionStatusBadge from "../components/SubmissionStatusBadge";
import { isAwaitingMarks, isProvisional } from "../lib/results";
import {
  Badge,
  Button,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Modal,
  SkeletonRows,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui";

const KpiCard = ({ label, value, detail, loading, to, onClick }) => {
  const content = (
    <>
      <div className="min-w-0">
        <div className="text-xs font-semibold text-[var(--color-text-muted)]">{label}</div>
        <div className="mt-1 text-3xl font-extrabold tabular-nums leading-none text-[var(--color-text)]" style={{ fontFamily: "var(--font-display)" }}>
          {loading ? <div className="h-8 w-14 rounded skeleton" /> : value}
        </div>
      </div>
      <p className="mt-3 mb-0 truncate text-xs text-[var(--color-text-muted)]">{detail}</p>
    </>
  );
  const className = "group relative block h-full min-w-0 overflow-hidden p-5 text-left transition-colors hover:bg-[var(--color-surface-subtle)] focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]";

  if (to) {
    return <Link to={to} className={className}>{content}</Link>;
  }
  return <button type="button" onClick={onClick} className={className}>{content}</button>;
};

const StudentDashboard = ({ user }) => {
  const [uploadError, setUploadError] = useState("");
  const [studyDeck, setStudyDeck] = useState(null);
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [recordQuery, setRecordQuery] = useState("");
  const [recordFilter, setRecordFilter] = useState("all");
  const [sectionsOpen, setSectionsOpen] = useState(false);
  const queryClient = useQueryClient();

  const { data: flashcardDecks = [], isLoading: flashcardsLoading } = useQuery({
    queryKey: ["flashcard-decks"],
    queryFn: async () => (await api.get("/flashcards/decks")).data,
  });

  const generateDeck = useMutation({
    mutationFn: async (file) => {
      const form = new FormData();
      form.append("file", file);
      return (await api.post("/flashcards/generate", form, { headers: { "Content-Type": "multipart/form-data" } })).data;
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

  const {
    data: studentAvailableExams = [],
    isLoading: studentAvailableLoading,
    error: studentAvailableError,
    refetch: refetchStudentAvailable,
  } = useQuery({
    queryKey: ["student-available-exams"],
    queryFn: async () => (await api.get("/exams/student/available")).data,
    refetchInterval: 15000,
  });

  useQuery({
    queryKey: ["exams"],
    queryFn: async () => (await api.get("/exams")).data,
    refetchInterval: 15000,
  });

  const { data: studentAssignments = [], isLoading: studentAssignmentsLoading } = useQuery({
    queryKey: ["student-assignments"],
    queryFn: async () => (await api.get("/assignments/student/available")).data,
    refetchInterval: 15000,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });

  const {
    data: mySubmissions = [],
    isLoading: mySubmissionsLoading,
    error: mySubmissionsError,
    refetch: refetchMySubmissions,
  } = useQuery({
    queryKey: ["my-submissions"],
    refetchOnMount: "always",
    refetchInterval: (query) =>
      query.state.data?.some(isAwaitingMarks)
        ? 4000
        : false,
    queryFn: async () => {
      const [examRes, assignmentRes] = await Promise.all([
        api.get("/submissions/my"),
        api.get("/assignments/student/results"),
      ]);
      const exams = examRes.data.map((submission) => ({
        ...submission,
        assessment_type: "exam",
        assessment: submission.exam,
        total_marks: submission.exam?.total_marks,
      }));
      const assignments = assignmentRes.data.map((submission) => ({
        ...submission,
        assessment_type: "assignment",
        assessment: submission.assignment,
        total_marks: submission.assignment?.total_marks,
      }));
      return [...exams, ...assignments].sort(
        (a, b) =>
          new Date(b.submitted_at || b.started_at || 0).getTime() -
          new Date(a.submitted_at || a.started_at || 0).getTime()
      );
    },
  });

  const {
    data: enrolledSections = [],
    isLoading: sectionsLoading,
    isError: sectionsError,
    error: sectionsErrorDetails,
  } = useQuery({
    queryKey: ["student-sections"],
    queryFn: async () => (await api.get("/sections")).data,
  });

  const { data: studentRecord } = useQuery({
    queryKey: ["student-record"],
    queryFn: async () => (await api.get("/sections/student/me")).data,
  });

  const activeAssignments = studentAssignments.filter((a) => a.state === "not_started" || a.state === "draft");
  const totalUpcoming = studentAvailableExams.length + activeAssignments.length;

  const scoredSubmissions = mySubmissions.filter(
    (submission) =>
      submission.status === "evaluated" && submission.total_score !== null && submission.total_marks > 0
  );
  const averageScore = scoredSubmissions.length
    ? Math.round(
        scoredSubmissions.reduce(
          (sum, submission) =>
            sum + (submission.total_score / submission.total_marks) * 100,
          0
        ) / scoredSubmissions.length
      )
    : null;

  const filteredRecords = mySubmissions.filter((sub) => {
    const matchesFilter = recordFilter === "all" ||
      (recordFilter === "evaluated" && sub.status === "evaluated") ||
      (recordFilter === "review" && sub.status === "grading_failed");
    const query = recordQuery.trim().toLowerCase();
    const matchesQuery = !query ||
      sub.assessment?.title?.toLowerCase().includes(query) ||
      sub.assessment?.subject?.toLowerCase().includes(query);
    return matchesFilter && matchesQuery;
  });

  void generateDeck;
  void deleteDeck;
  void uploadError;

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col gap-4 pb-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--color-text-muted)]">
            <span>Student workspace</span>
            <span className="text-[var(--color-border-strong)]">·</span>
            <span className="rounded bg-[var(--color-primary-soft)] px-2 py-0.5 text-[var(--color-primary)]">
              {studentRecord?.roll_number || "—"}
            </span>
          </div>
          <h1 className="mt-1 mb-0 text-3xl font-extrabold tracking-tight text-[var(--color-text)] sm:text-[34px]" style={{ fontFamily: "var(--font-display)" }}>
            Welcome back, {user?.full_name || "Student"}
          </h1>
          <p className="mt-1 mb-0 text-sm text-[var(--color-text-secondary)]">
            Track active assessments, inspect graded answer sheets, and review upcoming coursework.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link to="/results" className="shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="btn-fx-static h-9 px-3 text-xs"
            >
              <ClipboardList size={14} />
              My results
            </Button>
          </Link>
          <Link to="/flashcards" className="shrink-0">
            <Button
              size="sm"
              className="btn-fx-static h-9 px-3 text-xs"
            >
              <BookOpen size={14} />
              Study flashcards
            </Button>
          </Link>
        </div>
      </div>

      <section aria-label="Student academic progress overview" className="grid grid-cols-2 overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] shadow-[var(--shadow-xs)] lg:grid-cols-4">
        <div className="border-r border-b border-[var(--color-border)] lg:border-b-0">
          <KpiCard label="Average score" value={averageScore === null ? "—" : `${averageScore}%`} detail={`${scoredSubmissions.length} assessments evaluated`} loading={mySubmissionsLoading} to="/results" />
        </div>
        <div className="border-b border-[var(--color-border)] lg:border-b-0 lg:border-r">
          <KpiCard label="Available exams" value={studentAvailableExams.length} detail={studentAvailableExams.length ? "Ready to attempt" : "No open exam windows"} loading={studentAvailableLoading} to="/exams" />
        </div>
        <div className="border-r border-t border-[var(--color-border)] lg:border-t-0">
          <KpiCard label="Active assignments" value={activeAssignments.length} detail={activeAssignments.length ? "Assignments awaiting submission" : "All assignments submitted"} loading={studentAssignmentsLoading} to="/assignments" />
        </div>
        <div className="border-t border-[var(--color-border)] lg:border-t-0">
          <KpiCard
            label="Enrolled sections"
            value={enrolledSections.length}
            detail={sectionsLoading ? "Loading your sections..." : enrolledSections.map((section) => section.name).join(" · ") || "No sections enrolled"}
            loading={sectionsLoading}
            onClick={() => setSectionsOpen(true)}
          />
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <section className="overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] shadow-[var(--shadow-xs)] lg:col-span-8">
          <CardHeader>
            <div>
              <CardTitle>Previous records</CardTitle>
              <CardDescription>Search and filter your completed assessment results</CardDescription>
            </div>
            <Link to="/results"><Button variant="ghost" size="sm">View all<ChevronRight size={15} /></Button></Link>
          </CardHeader>

          <div className="flex flex-col gap-3 border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-1">
              {[
                ["all", `All (${mySubmissions.length})`],
                ["evaluated", `Evaluated (${mySubmissions.filter((s) => s.status === "evaluated").length})`],
                ["review", `Review (${mySubmissions.filter((s) => s.status === "grading_failed").length})`],
              ].map(([id, label]) => (
                <button key={id} type="button" onClick={() => setRecordFilter(id)} className={`h-7 rounded-md px-2.5 text-xs font-semibold transition-colors ${recordFilter === id ? "bg-[var(--color-card)] text-[var(--color-text)] shadow-[var(--shadow-xs)]" : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"}`}>
                  {label}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
              <input value={recordQuery} onChange={(e) => setRecordQuery(e.target.value)} placeholder="Search assessment..." className="h-8 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] pl-8 pr-8 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-primary)]" />
              {recordQuery && <button type="button" onClick={() => setRecordQuery("")} aria-label="Clear search" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"><X size={14} /></button>}
            </div>
          </div>

          <CardContent className="p-0">
            {mySubmissionsLoading ? <div className="p-5"><SkeletonRows count={4} height={48} /></div> : isMissingStudentRecord(mySubmissionsError) ? (
              <EmptyState preset="noSection" bare onAction={() => refetchMySubmissions()} />
            ) : mySubmissionsError ? (
              <p role="alert" className="p-5 text-sm text-[var(--color-danger)]">
                {friendlyError(mySubmissionsError, "Your assessment results could not be loaded.")}
              </p>
            ) : filteredRecords.length > 0 ? (
              <Table>
                <TableHead><TableRow><TableHeader>Assessment</TableHeader><TableHeader>Date</TableHeader><TableHeader>Status</TableHeader><TableHeader>Score</TableHeader><TableHeader align="right">Action</TableHeader></TableRow></TableHead>
                <TableBody>
                  {filteredRecords.slice(0, 8).map((sub) => (
                    <TableRow key={`${sub.assessment_type}-${sub.id}`}>
                      <TableCell className="font-semibold">{sub.assessment?.title || (sub.assessment_type === "assignment" ? "Assignment submission" : "Exam submission")}</TableCell>
                      <TableCell numeric className="text-[var(--color-text-secondary)]">{sub.submitted_at || sub.started_at ? new Date(sub.submitted_at || sub.started_at).toLocaleDateString() : "—"}</TableCell>
                      <TableCell><SubmissionStatusBadge status={sub.status} forStudent provisional={isProvisional(sub)} /></TableCell>
                      <TableCell numeric className="font-bold">{sub.total_score !== null ? `${sub.total_score} / ${sub.total_marks ?? "—"}` : "—"}</TableCell>
                      <TableCell align="right"><Link to={sub.assessment_type === "assignment" ? `/assignments/${sub.assignment_id}` : `/results/${sub.exam_id}`}><Button variant="ghost" size="sm">Feedback<ChevronRight size={14} /></Button></Link></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <EmptyState icon={FolderOpen} title="No matching records" description="Your submitted exams, assignments, and feedback will appear here." />
            )}
          </CardContent>
        </section>

        <aside className="space-y-6 lg:col-span-4">
          <section className="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-5 shadow-[var(--shadow-xs)]">
            <div className="flex items-center justify-between gap-3">
              <h2 className="m-0 flex items-center gap-2 text-[15px] font-bold text-[var(--color-text)]">Upcoming & open</h2>
              {totalUpcoming > 0 && <span className="rounded-full bg-[var(--color-primary-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--color-primary)]">{totalUpcoming} pending</span>}
            </div>

            {isMissingStudentRecord(studentAvailableError) ? (
              <EmptyState preset="noSection" onAction={() => refetchStudentAvailable()} />
            ) : totalUpcoming === 0 ? (
              <div className="mt-4 rounded-lg border border-dashed border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-4 py-6 text-center">
                <p className="mb-0 text-sm font-semibold">All caught up!</p>
                <p className="mt-1 mb-0 text-xs text-[var(--color-text-muted)]">No active exams or pending assignments.</p>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-[var(--color-border)]">
                {studentAvailableExams.slice(0, 3).map((exam) => {
                  const isUpcoming = new Date(exam.start_time).getTime() > Date.now();
                  return (
                    <div key={exam.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--color-primary)]"><Clock size={12} />Exam · {exam.duration_minutes} min</div>
                        <p className="mt-0.5 mb-0 truncate text-sm font-bold text-[var(--color-text)]">{exam.title}</p>
                        <p className="mt-0.5 mb-0 text-xs text-[var(--color-text-muted)]">{exam.subject} · {exam.total_marks} marks</p>
                      </div>
                      <Link to={`/exam/${exam.id}`}><Button size="sm">{isUpcoming ? "Lobby" : "Start"}</Button></Link>
                    </div>
                  );
                })}
                {activeAssignments.slice(0, 3).map((assignment) => (
                  <div key={assignment.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-info)]">Assignment</div>
                      <p className="mt-0.5 mb-0 truncate text-sm font-bold text-[var(--color-text)]">{assignment.title}</p>
                      <p className="mt-0.5 mb-0 text-xs text-[var(--color-text-muted)]">{assignment.total_marks} marks</p>
                    </div>
                    <Link to={`/assignments/${assignment.id}`}><Button variant="outline" size="sm">Open</Button></Link>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-5 shadow-[var(--shadow-xs)]">
            <div className="flex items-center justify-between gap-3">
              <h2 className="m-0 flex items-center gap-2 text-[15px] font-bold">Study flashcards</h2>
              <Link to="/flashcards" className="text-xs font-bold text-[var(--color-primary)]">View all</Link>
            </div>
            {flashcardsLoading ? <div className="mt-4 h-20 rounded skeleton" /> : flashcardDecks.length ? (
              <div className="mt-4 space-y-3">
                {flashcardDecks.slice(0, 3).map((deck) => (
                  <article key={deck.id} className="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-4">
                    <div className="flex items-center justify-between gap-3 text-[11px] text-[var(--color-text-muted)]">
                      <span className="truncate">{deck.source_filename || "Study material"}</span>
                      <span className="shrink-0">{deck.card_count ?? deck.cards?.length ?? 0} cards</span>
                    </div>
                    <h3 className="mt-2 mb-1 truncate text-sm font-bold text-[var(--color-text)]" style={{ fontFamily: "var(--font-display)" }}>
                      {deck.title}
                    </h3>
                    <p className="m-0 text-xs text-[var(--color-text-muted)]">
                      Created {deck.created_at
                        ? new Date(deck.created_at).toLocaleDateString(undefined, { dateStyle: "medium" })
                        : "recently"}
                    </p>
                    <div className="mt-3 border-t border-[var(--color-border)] pt-3">
                      <Button
                        variant="outline"
                        fullWidth
                        size="sm"
                        onClick={() => openDeck(deck.id)}
                      >
                        Start study session
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="mt-4 rounded-lg border border-dashed border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-4 text-center">
                <p className="mb-2 text-sm font-semibold">Build your next study deck</p>
                <Link to="/flashcards"><Button variant="outline" size="sm">Open flashcards</Button></Link>
              </div>
            )}
          </section>
        </aside>
      </div>

      <Modal
        open={sectionsOpen}
        onClose={() => setSectionsOpen(false)}
        title="Enrolled sections"
        subtitle={`${enrolledSections.length} section${enrolledSections.length === 1 ? "" : "s"}`}
      >
        {sectionsError ? (
          <p className="m-0 text-sm text-[var(--color-danger)]">
            {friendlyError(sectionsErrorDetails, "Your enrolled sections could not be loaded.")}
          </p>
        ) : sectionsLoading ? (
          <SkeletonRows count={2} height={56} />
        ) : enrolledSections.length > 0 ? (
          <div className="space-y-3">
            {enrolledSections.map((section) => (
              <div key={section.id} className="flex items-start gap-3 rounded-lg border border-[var(--color-border)] p-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                  <Building2 size={18} />
                </span>
                <div className="min-w-0">
                  <p className="m-0 font-semibold text-[var(--color-text)]">{section.name}</p>
                  <p className="mb-0 mt-1 text-sm text-[var(--color-text-muted)]">
                    {[section.department, section.subject, section.semester].filter(Boolean).join(" · ")}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState icon={Building2} title="No sections yet" description="Your enrolled classroom sections will appear here." />
        )}
      </Modal>

      <Modal open={Boolean(studyDeck)} onClose={() => setStudyDeck(null)} title={studyDeck?.title} subtitle={studyDeck ? `Card ${cardIndex + 1} of ${studyDeck.cards.length}` : undefined} size="md" footer={<><Button variant="secondary" onClick={() => moveCard(-1)}><ChevronLeft size={16} />Previous</Button><Button onClick={() => moveCard(1)}>Next<ChevronRight size={16} /></Button></>}>
        {studyDeck && (
          <button type="button" onClick={() => setCardFlipped((flipped) => !flipped)} className={`flex min-h-[240px] w-full flex-col items-center justify-center gap-4 rounded-[var(--radius-lg)] border-2 p-7 text-center transition-all ${cardFlipped ? "border-[var(--color-primary)] bg-[var(--color-primary-soft)]" : "border-[var(--color-border-strong)] bg-[var(--color-surface-subtle)] hover:border-[var(--color-primary)]"}`}>
            <Badge tone="primary">{cardFlipped ? "Answer" : "Question"}</Badge>
            <span className="max-w-md text-lg font-semibold leading-relaxed text-[var(--color-text)]" style={{ fontFamily: "var(--font-display)" }}>{cardFlipped ? studyDeck.cards[cardIndex].answer : studyDeck.cards[cardIndex].question}</span>
            <span className="text-xs text-[var(--color-text-muted)]">Click to {cardFlipped ? "see question" : "reveal answer"}</span>
          </button>
        )}
      </Modal>
    </div>
  );
};

export default StudentDashboard;
