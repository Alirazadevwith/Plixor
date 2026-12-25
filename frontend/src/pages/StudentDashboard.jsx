import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  ClipboardList,
  Clock,
  BarChart3,
  Layers3,
  ChevronLeft,
  ChevronRight,
  Inbox,
  FolderOpen,
  ArrowRight,
  CheckCircle2,
  BookOpen,
} from "lucide-react";
import api from "../api/api";
import friendlyError from "../lib/errors";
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
  Modal,
  SkeletonGrid,
  SkeletonRows,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui";

const KpiCard = ({ label, value, icon: Icon, loading, tone = "primary" }) => {
  const iconTone =
    tone === "success"
      ? "bg-[var(--color-success-soft)] text-[var(--color-success)]"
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
      return (
        await api.post("/flashcards/generate", form, {
          headers: { "Content-Type": "multipart/form-data" },
        })
      ).data;
    },
    onSuccess: () => {
      setUploadError("");
      queryClient.invalidateQueries({ queryKey: ["flashcard-decks"] });
    },
    onError: (error) =>
      setUploadError(friendlyError(error, "Flashcards could not be generated.")),
  });

  const deleteDeck = useMutation({
    mutationFn: async (deckId) =>
      (await api.delete(`/flashcards/decks/${deckId}`)).data,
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
      setUploadError(
        friendlyError(error, "This flashcard deck could not be opened.")
      );
    }
  };

  const moveCard = (direction) => {
    if (!studyDeck?.cards?.length) return;
    setCardIndex(
      (current) =>
        (current + direction + studyDeck.cards.length) % studyDeck.cards.length
    );
    setCardFlipped(false);
  };

  const {
    data: studentAvailableExams = [],
    isLoading: studentAvailableLoading,
  } = useQuery({
    queryKey: ["student-available-exams"],
    queryFn: async () => {
      const res = await api.get("/exams/student/available");
      return res.data;
    },
    refetchInterval: 15000,
  });

  useQuery({
    queryKey: ["exams"],
    queryFn: async () => {
      const res = await api.get("/exams");
      return res.data;
    },
    refetchInterval: 15000,
  });

  const {
    data: studentAssignments = [],
    isLoading: studentAssignmentsLoading,
  } = useQuery({
    queryKey: ["student-assignments"],
    queryFn: async () => {
      const res = await api.get("/assignments/student/available");
      return res.data;
    },
  });

  const { data: mySubmissions = [], isLoading: mySubmissionsLoading } = useQuery(
    {
      queryKey: ["my-submissions"],
      queryFn: async () => {
        const res = await api.get("/submissions/my");
        return res.data;
      },
    }
  );

  const activeAssignments = studentAssignments.filter(
    (a) => a.state === "not_started" || a.state === "draft"
  );
  const completedAssignments = studentAssignments.filter((a) =>
    ["submitted", "evaluated", "grading_failed"].includes(a.state)
  );
  const completedExamsCount = mySubmissions.filter(
    (s) => s.status !== "in_progress"
  ).length;
  const totalUpcoming = studentAvailableExams.length + activeAssignments.length;

  void generateDeck;
  void deleteDeck;
  void openDeck;
  void uploadError;
  void flashcardsLoading;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Available exams"
          value={studentAvailableExams.length}
          icon={ClipboardList}
          loading={studentAvailableLoading}
          tone="primary"
        />
        <KpiCard
          label="Completed exams"
          value={completedExamsCount}
          icon={CheckCircle2}
          loading={mySubmissionsLoading}
          tone="success"
        />
        <KpiCard
          label="Active assignments"
          value={activeAssignments.length}
          icon={Layers3}
          loading={studentAssignmentsLoading}
          tone="info"
        />
        <KpiCard
          label="Submitted assignments"
          value={completedAssignments.length}
          icon={BookOpen}
          loading={studentAssignmentsLoading}
          tone="success"
        />
      </div>

      <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-12 h-12 rounded-[var(--radius-md)] bg-[var(--color-primary-soft)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
            <Layers3 size={22} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-primary)]">
              Study corner
            </div>
            <h3
              className="text-base font-bold text-[var(--color-text)] m-0"
              style={{ fontFamily: "var(--font-display)" }}
            >
              AI Flashcards
            </h3>
            <p className="text-sm text-[var(--color-text-secondary)] mt-0.5 mb-0">
              {flashcardDecks.length > 0
                ? `${flashcardDecks.length} deck${flashcardDecks.length === 1 ? "" : "s"} ready to review before your next exam.`
                : "Upload your notes to generate flip-card study decks in seconds."}
            </p>
          </div>
        </div>
        <Link to="/flashcards" className="shrink-0">
          <Button variant="outline">
            Open flashcards
            <ArrowRight size={15} />
          </Button>
        </Link>
      </Card>

      <Card padding="none">
        <CardHeader>
          <div>
            <CardTitle>Available & upcoming assessments</CardTitle>
            <CardDescription>
              Exams and assignments currently open for submission
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {studentAvailableLoading ? (
            <SkeletonGrid count={2} height={190} />
          ) : totalUpcoming > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {studentAvailableExams.map((exam) => {
                const isUpcoming =
                  new Date(exam.start_time).getTime() > Date.now();
                return (
                  <Card
                    key={`exam-${exam.id}`}
                    interactive
                    className="flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3 mb-3">
                        <div className="min-w-0">
                          <div
                            className="text-base font-bold text-[var(--color-text)] truncate"
                            style={{ fontFamily: "var(--font-display)" }}
                          >
                            {exam.title}
                          </div>
                          <div className="text-xs text-[var(--color-text-muted)] mt-0.5">
                            {exam.subject}
                          </div>
                        </div>
                        <Badge tone="primary" className="capitalize">
                          {exam.exam_type}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--color-text-secondary)] mb-3.5">
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                          <Clock size={13} className="text-[var(--color-primary)]" />
                          {exam.duration_minutes} mins
                        </span>
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                          <BarChart3 size={13} className="text-[var(--color-primary)]" />
                          {exam.total_marks} marks
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[var(--color-border)]">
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

                    <Link to={`/exam/${exam.id}`}>
                      <Button fullWidth>
                        {isUpcoming ? "Join lobby" : "Start exam"}
                      </Button>
                    </Link>
                  </Card>
                );
              })}

              {activeAssignments.map((assignment) => (
                <Card
                  key={`assignment-${assignment.id}`}
                  interactive
                  className="flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="min-w-0">
                        <div
                          className="text-base font-bold text-[var(--color-text)] truncate"
                          style={{ fontFamily: "var(--font-display)" }}
                        >
                          {assignment.title}
                        </div>
                        <div className="text-xs text-[var(--color-text-muted)] mt-0.5">
                          Written assignment
                        </div>
                      </div>
                      <Badge tone="info">Assignment</Badge>
                    </div>
                    <div className="text-xs text-[var(--color-text-secondary)] tabular-nums">
                      {assignment.total_marks} marks
                    </div>
                  </div>
                  <Link to={`/assignments/${assignment.id}`}>
                    <Button variant="outline" fullWidth>
                      Open assignment
                    </Button>
                  </Link>
                </Card>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Inbox}
              title="No active assessments"
              description="When your instructor publishes an exam or assignment, it will appear here."
            />
          )}
        </CardContent>
      </Card>

      <Card padding="none">
        <CardHeader>
          <div>
            <CardTitle>Previous records</CardTitle>
            <CardDescription>
              A summary of your completed assessments
            </CardDescription>
          </div>
          <Link to="/results">
            <Button variant="ghost" size="sm">
              View all
              <ChevronRight size={15} />
            </Button>
          </Link>
        </CardHeader>
        <CardContent>
          {mySubmissionsLoading ? (
            <SkeletonRows count={3} height={48} />
          ) : mySubmissions.length > 0 ? (
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeader>Exam</TableHeader>
                  <TableHeader>Date</TableHeader>
                  <TableHeader>Status</TableHeader>
                  <TableHeader>Score</TableHeader>
                  <TableHeader align="right">Action</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {mySubmissions.slice(0, 5).map((sub) => (
                  <TableRow key={sub.id}>
                    <TableCell className="font-semibold">
                      {sub.exam?.title}
                    </TableCell>
                    <TableCell
                      numeric
                      className="text-[var(--color-text-secondary)]"
                    >
                      {new Date(sub.started_at).toLocaleDateString()}
                    </TableCell>
                    <TableCell>
                      <SubmissionStatusBadge status={sub.status} />
                    </TableCell>
                    <TableCell numeric className="font-bold">
                      {sub.total_score !== null
                        ? `${sub.total_score} / ${sub.exam?.total_marks}`
                        : "—"}
                    </TableCell>
                    <TableCell align="right">
                      <Link to={`/results/${sub.exam_id}`}>
                        <Button variant="ghost" size="sm">
                          Feedback
                          <ChevronRight size={14} />
                        </Button>
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <EmptyState
              icon={FolderOpen}
              title="No previous records yet"
              description="Your submitted exams and feedback will appear here once completed."
            />
          )}
        </CardContent>
      </Card>

      <Modal
        open={Boolean(studyDeck)}
        onClose={() => setStudyDeck(null)}
        title={studyDeck?.title}
        subtitle={
          studyDeck
            ? `Card ${cardIndex + 1} of ${studyDeck.cards.length}`
            : undefined
        }
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => moveCard(-1)}>
              <ChevronLeft size={16} />
              Previous
            </Button>
            <Button onClick={() => moveCard(1)}>
              Next
              <ChevronRight size={16} />
            </Button>
          </>
        }
      >
        {studyDeck && (
          <button
            type="button"
            onClick={() => setCardFlipped((flipped) => !flipped)}
            className={`w-full min-h-[240px] rounded-[var(--radius-lg)] border-2 p-7 text-center flex flex-col items-center justify-center gap-4 cursor-pointer transition-all ${
              cardFlipped
                ? "border-[var(--color-primary)] bg-[var(--color-primary-soft)]"
                : "border-[var(--color-border-strong)] bg-[var(--color-surface-subtle)] hover:border-[var(--color-primary)]"
            }`}
          >
            <Badge tone="primary">
              {cardFlipped ? "Answer" : "Question"}
            </Badge>
            <span
              className="text-lg font-semibold text-[var(--color-text)] leading-relaxed max-w-md"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {cardFlipped
                ? studyDeck.cards[cardIndex].answer
                : studyDeck.cards[cardIndex].question}
            </span>
            <span className="text-xs text-[var(--color-text-muted)]">
              Click to {cardFlipped ? "see question" : "reveal answer"}
            </span>
          </button>
        )}
      </Modal>
    </div>
  );
};

export default StudentDashboard;
