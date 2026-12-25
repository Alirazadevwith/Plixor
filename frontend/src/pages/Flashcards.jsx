import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Layers3, Trash2, Upload, X } from "lucide-react";
import api from "../api/api";
import friendlyError from "../lib/errors";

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
      return (await api.post("/flashcards/generate", form, {
        headers: { "Content-Type": "multipart/form-data" },
      })).data;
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

  const handleFile = (event) => {
    const file = event.target.files?.[0];
    if (file) generateDeck.mutate(file);
    event.target.value = "";
  };

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 28, gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700, color: "#1A202C", margin: 0 }}>Flashcards</h1>
          <p style={{ fontSize: 14, color: "#718096", margin: "4px 0 0" }}>Generate and review study flashcards.</p>
        </div>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={generateDeck.isPending}
          style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "10px 16px", border: 0, borderRadius: 6, background: "#4A90E2", color: "#FFFFFF", fontSize: 13, fontWeight: 600, cursor: generateDeck.isPending ? "wait" : "pointer" }}
        >
          <Upload size={16} />
          {generateDeck.isPending ? "Generating..." : "Upload Study Material"}
        </button>
        <input ref={fileInputRef} type="file" accept=".pdf,.doc,.docx,.txt" onChange={handleFile} style={{ display: "none" }} />
      </div>

      {uploadError && (
        <div style={{ marginBottom: 20, padding: "12px 14px", border: "1px solid #FEB2B2", borderRadius: 8, background: "#FFF5F5", color: "#C53030", fontSize: 13 }}>
          {uploadError}
        </div>
      )}

      {isLoading ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 16 }}>
          {[1, 2, 3].map((item) => <div key={item} className="skeleton" style={{ height: 180, borderRadius: 8 }} />)}
        </div>
      ) : decks.length > 0 ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 16 }}>
          {decks.map((deck) => (
            <article key={deck.id} style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 8, padding: 20, boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
                <div style={{ width: 44, height: 44, borderRadius: 8, background: "#EBF4FF", color: "#4A90E2", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Layers3 size={21} />
                </div>
                <button type="button" aria-label={`Delete ${deck.title}`} onClick={() => deleteDeck.mutate(deck.id)} style={{ width: 32, height: 32, border: 0, borderRadius: 6, background: "#FFFFFF", color: "#A0AEC0", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
                  <Trash2 size={16} />
                </button>
              </div>
              <h2 style={{ fontSize: 16, fontWeight: 700, color: "#1A202C", margin: "16px 0 4px" }}>{deck.title}</h2>
              <p style={{ fontSize: 12, color: "#718096", margin: 0 }}>{deck.card_count} cards</p>
              <button type="button" onClick={() => openDeck(deck.id)} style={{ width: "100%", marginTop: 18, padding: "9px 12px", border: "1px solid #4A90E2", borderRadius: 6, background: "#FFFFFF", color: "#4A90E2", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
                Study Deck
              </button>
            </article>
          ))}
        </div>
      ) : (
        <div style={{ minHeight: 360, background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 8, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: "#718096", textAlign: "center", padding: 24 }}>
          <div style={{ width: 56, height: 56, borderRadius: 8, background: "#EBF4FF", color: "#4A90E2", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 14 }}>
            <Layers3 size={24} />
          </div>
          <h2 style={{ fontSize: 16, color: "#1A202C", margin: 0 }}>No flashcard decks yet</h2>
          <p style={{ fontSize: 13, margin: "8px 0 16px" }}>Upload study material to generate a deck.</p>
          <button type="button" onClick={() => fileInputRef.current?.click()} style={{ padding: "9px 14px", border: 0, borderRadius: 6, background: "#4A90E2", color: "#FFFFFF", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
            Upload Material
          </button>
        </div>
      )}

      {studyDeck && (
        <div role="dialog" aria-modal="true" aria-label={`Study ${studyDeck.title}`} onMouseDown={(event) => event.target === event.currentTarget && setStudyDeck(null)} style={{ position: "fixed", inset: 0, zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: 20, background: "rgba(26,32,44,0.48)" }}>
          <div style={{ width: "min(560px, 100%)", background: "#FFFFFF", borderRadius: 10, boxShadow: "0 24px 60px rgba(26,32,44,0.24)", padding: 20 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700, color: "#1A202C" }}>{studyDeck.title}</div>
                <div style={{ marginTop: 3, fontSize: 12, color: "#718096" }}>Card {cardIndex + 1} of {studyDeck.cards.length}</div>
              </div>
              <button type="button" aria-label="Close study mode" onClick={() => setStudyDeck(null)} style={{ width: 34, height: 34, display: "inline-flex", alignItems: "center", justifyContent: "center", border: 0, borderRadius: 6, background: "#F7F8FC", color: "#4A5568", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <button type="button" onClick={() => setCardFlipped((flipped) => !flipped)} style={{ width: "100%", minHeight: 260, border: "1px solid #4A90E2", borderRadius: 8, background: cardFlipped ? "#EBF4FF" : "#FFFFFF", color: "#1A202C", cursor: "pointer", padding: 28, textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
              <span style={{ marginBottom: 14, color: "#4A90E2", fontSize: 11, fontWeight: 700, textTransform: "uppercase" }}>{cardFlipped ? "Answer" : "Question"}</span>
              <span style={{ maxWidth: 450, fontSize: 18, lineHeight: 1.55, fontWeight: 600 }}>{cardFlipped ? studyDeck.cards[cardIndex].answer : studyDeck.cards[cardIndex].question}</span>
              <span style={{ marginTop: 18, color: "#718096", fontSize: 12 }}>Click to {cardFlipped ? "see question" : "reveal answer"}</span>
            </button>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 16 }}>
              <button type="button" onClick={() => moveCard(-1)} style={{ display: "inline-flex", alignItems: "center", gap: 6, border: "1px solid #E2E8F0", borderRadius: 6, background: "#FFFFFF", color: "#4A5568", padding: "9px 12px", cursor: "pointer", fontSize: 13 }}>
                <ChevronLeft size={16} /> Previous
              </button>
              <button type="button" onClick={() => moveCard(1)} style={{ display: "inline-flex", alignItems: "center", gap: 6, border: 0, borderRadius: 6, background: "#4A90E2", color: "#FFFFFF", padding: "9px 12px", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>
                Next <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Flashcards;
