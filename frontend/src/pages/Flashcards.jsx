import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import api from "../api/api";
import friendlyError from "../lib/errors";
import ErrorNotice from "../components/ErrorNotice";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingState,
  Modal,
  SkeletonGrid,
} from "../components/ui";

const Flashcards = () => {
  const fileInputRef = useRef(null);
  const queryClient = useQueryClient();
  const [uploadError, setUploadError] = useState("");
  const [studyDeck, setStudyDeck] = useState(null);
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);

  const { data: decks = [], isLoading } = useQuery({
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
      setUploadError(friendlyError(error, "We couldn't create your flashcards. Please try again.")),
  });

  const deleteDeck = useMutation({
    mutationFn: async (deckId) =>
      (await api.delete(`/flashcards/decks/${deckId}`)).data,
    onSuccess: (_, deckId) => {
      if (studyDeck?.id === deckId) setStudyDeck(null);
      queryClient.invalidateQueries({ queryKey: ["flashcard-decks"] });
    },
  });

  const updateMastery = useMutation({
    mutationFn: async ({ deckId, cardId, is_mastered }) =>
      (
        await api.patch(
          `/flashcards/decks/${deckId}/cards/${cardId}/mastery`,
          { is_mastered }
        )
      ).data,
    onSuccess: (updatedCard) => {
      setStudyDeck((current) => {
        if (!current) return current;
        const cards = current.cards.map((card) =>
          card.id === updatedCard.id
            ? { ...card, is_mastered: updatedCard.is_mastered }
            : card
        );
        return {
          ...current,
          cards,
          mastered_count: cards.filter((card) => card.is_mastered).length,
        };
      });
      queryClient.invalidateQueries({ queryKey: ["flashcard-decks"] });
    },
    onError: (error) =>
      setUploadError(friendlyError(error, "Flashcard progress could not be saved.")),
  });

  const openDeck = async (deckId) => {
    try {
      const deck = (await api.get(`/flashcards/decks/${deckId}`)).data;
      setStudyDeck(deck);
      setCardIndex(0);
      setCardFlipped(false);
    } catch (error) {
      setUploadError(
        friendlyError(error, "We couldn't open this deck. Please try again.")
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

  const handleFile = (event) => {
    const file = event.target.files?.[0];
    if (file) generateDeck.mutate(file);
    event.target.value = "";
  };

  const activeCard = studyDeck?.cards?.[cardIndex];

  return (
    <div className="flex flex-col gap-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl sm:text-3xl font-bold text-[var(--color-text)] m-0 tracking-tight"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Flashcards
          </h1>
          <p className="text-sm text-[var(--color-text-muted)] mt-1 mb-0">
            Review key course definitions and study before assessments.
          </p>
        </div>
        <Button
          onClick={() => fileInputRef.current?.click()}
          loading={generateDeck.isPending}
          size="sm"
          aria-label="Upload study material"
          title="Upload study material"
          className="btn-fx-static -mr-3 h-11 w-11 shrink-0 self-start rounded-l-full rounded-r-none p-0 sm:-mr-6 sm:self-auto lg:-mr-8"
        >
          <Plus size={18} />
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,.txt"
          onChange={handleFile}
          className="hidden"
        />
      </div>

      {uploadError && (
        <ErrorNotice
          message={uploadError}
          onDismiss={() => setUploadError("")}
        />
      )}

      {isLoading ? (
        <SkeletonGrid count={3} height={196} />
      ) : decks.length === 0 && generateDeck.isPending ? (
        <LoadingState label="Creating your flashcards..." />
      ) : decks.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {decks.map((deck) => {
            const cardCount = deck.card_count ?? deck.cards?.length ?? 0;
            const masteredCount = deck.mastered_count ?? 0;
            const masteryPercent = cardCount
              ? Math.round((masteredCount / cardCount) * 100)
              : 0;

            return (
              <Card
                key={deck.id}
                className="group flex min-h-[204px] w-full max-w-[440px] flex-col gap-4 border-[var(--color-border)] transition-[border-color,box-shadow] duration-200 hover:border-[var(--color-primary-border)] hover:shadow-[var(--shadow-md)]"
              >
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="min-w-0">
                    <p className="m-0 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                      Study deck
                    </p>
                    <p className="m-0 truncate text-xs text-[var(--color-text-secondary)]">
                      {deck.source_filename || "Study material"}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-2.5 py-1 text-xs font-medium tabular-nums text-[var(--color-text-secondary)]">
                    {deck.card_count ?? deck.cards?.length ?? 0} cards
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${deck.title}`}
                    onClick={() => deleteDeck.mutate(deck.id)}
                    className="btn-fx-static h-8 w-8 text-[var(--color-text-muted)] hover:text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]"
                  >
                    <Trash2 size={16} />
                  </Button>
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <h2
                  className="m-0 truncate text-lg font-semibold leading-snug text-[var(--color-text)]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {deck.title}
                </h2>
                <p className="mt-2 mb-0 flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
                  <CalendarDays size={13} className="shrink-0" />
                  Created{" "}
                  {deck.created_at
                    ? new Date(deck.created_at).toLocaleDateString(undefined, {
                        dateStyle: "medium",
                      })
                    : "recently"}
                </p>
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                  <span className="text-[var(--color-text-muted)]">Mastery</span>
                  <span className="font-semibold tabular-nums text-[var(--color-text)]">
                    {masteredCount} / {cardCount}
                    <span className="ml-1.5 text-[var(--color-text-muted)]">
                      ({masteryPercent}%)
                    </span>
                  </span>
                </div>
                <div
                  className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-surface-subtle)]"
                  role="progressbar"
                  aria-label={`${deck.title} mastery`}
                  aria-valuemin={0}
                  aria-valuemax={cardCount}
                  aria-valuenow={masteredCount}
                >
                  <div
                    className="h-full rounded-full bg-[var(--color-success)] transition-[width] duration-300"
                    style={{ width: `${masteryPercent}%` }}
                  />
                </div>
              </div>
              <div className="border-t border-[var(--color-border)] pt-3">
                <Button
                  variant="secondary"
                  fullWidth
                  onClick={() => openDeck(deck.id)}
                  className="btn-fx-static group-hover:border-[var(--color-primary-border)] group-hover:text-[var(--color-primary)]"
                >
                  <BookOpen size={16} />
                  Start study session
                </Button>
              </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <EmptyState
          preset="flashcardDecks"
          icon={null}
          onAction={() => fileInputRef.current?.click()}
        />
      )}

      <Modal
        open={Boolean(studyDeck)}
        onClose={() => setStudyDeck(null)}
        title={studyDeck?.title}
        subtitle={
          studyDeck?.cards?.length
            ? `Card ${cardIndex + 1} of ${studyDeck.cards.length}`
            : undefined
        }
        ariaLabel={studyDeck ? `Study ${studyDeck.title}` : "Study flashcards"}
        size="md"
        footer={
          <div className="w-full flex items-center justify-between gap-3">
            <Button variant="secondary" onClick={() => moveCard(-1)}>
              <ChevronLeft size={16} />
              Previous
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setCardFlipped((flipped) => !flipped)}
            >
              <RotateCcw size={14} />
              Flip
            </Button>
            <Button onClick={() => moveCard(1)}>
              Next
              <ChevronRight size={16} />
            </Button>
          </div>
        }
      >
        {activeCard && (
          <div className="flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={() => setCardFlipped((flipped) => !flipped)}
              className={`w-full min-h-[260px] p-7 rounded-[var(--radius-lg)] border transition-all duration-200 cursor-pointer flex flex-col items-center justify-center text-center ${
                cardFlipped
                  ? "bg-[var(--color-primary-soft)] border-[var(--color-primary-border)]"
                  : "bg-[var(--color-surface-subtle)] border-[var(--color-border-strong)] hover:border-[var(--color-primary)]"
              }`}
            >
              <Badge tone={cardFlipped ? "primary" : "neutral"} className="mb-4">
                {cardFlipped ? "Answer" : "Question"}
              </Badge>
              <span className="max-w-md text-lg font-semibold leading-relaxed text-[var(--color-text)]">
                {cardFlipped ? activeCard.answer : activeCard.question}
              </span>
              <span className="mt-5 text-xs font-medium text-[var(--color-text-muted)]">
                Click card to {cardFlipped ? "view question" : "reveal answer"}
              </span>
            </button>
            <Button
              size="sm"
              variant={activeCard.is_mastered ? "success" : "secondary"}
              loading={updateMastery.isPending}
              onClick={() =>
                updateMastery.mutate({
                  deckId: studyDeck.id,
                  cardId: activeCard.id,
                  is_mastered: !activeCard.is_mastered,
                })
              }
            >
              {activeCard.is_mastered && <Check size={14} />}
              {activeCard.is_mastered ? "Mastered · undo" : "Mark as mastered"}
            </Button>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default Flashcards;
