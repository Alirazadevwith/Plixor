import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Layers3, RotateCcw, Trash2, Upload } from "lucide-react";
import api from "../api/api";
import friendlyError from "../lib/errors";
import ErrorNotice from "../components/ErrorNotice";
import {
  Badge,
  Button,
  Card,
  EmptyState,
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
            Generate and review study flashcard decks from your course material.
          </p>
        </div>
        <Button
          onClick={() => fileInputRef.current?.click()}
          loading={generateDeck.isPending}
          className="self-start sm:self-auto"
        >
          <Upload size={16} />
          {generateDeck.isPending ? "Generating..." : "Upload Study Material"}
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.doc,.docx,.txt"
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
      ) : decks.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {decks.map((deck) => (
            <Card
              key={deck.id}
              interactive
              className="flex flex-col justify-between gap-5"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="w-11 h-11 rounded-[var(--radius-md)] bg-[var(--color-primary-soft)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
                    <Layers3 size={20} />
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${deck.title}`}
                    onClick={() => deleteDeck.mutate(deck.id)}
                    className="text-[var(--color-text-muted)] hover:text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]"
                  >
                    <Trash2 size={16} />
                  </Button>
                </div>
                <h2
                  className="text-base font-bold text-[var(--color-text)] mt-4 mb-1.5 leading-snug"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {deck.title}
                </h2>
                <Badge tone="neutral" className="tabular-nums">
                  {deck.card_count} cards
                </Badge>
              </div>
              <Button
                variant="outline"
                fullWidth
                onClick={() => openDeck(deck.id)}
              >
                Study Deck
              </Button>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Layers3}
          title="No flashcard decks yet"
          description="Upload a PDF, document, or text file to automatically generate a study deck."
          actionLabel="Upload Material"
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
        )}
      </Modal>
    </div>
  );
};

export default Flashcards;
