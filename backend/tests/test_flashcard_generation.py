from types import SimpleNamespace

from models.enums import ExtractionStatus
from schemas.ai_schemas import AIGeneratedFlashcard
from services.ai_service import ai_service
from tests.conftest import auth_headers


async def test_student_can_generate_and_save_flashcard_deck(
    client, make_student, monkeypatch
):
    student = await make_student()

    async def fake_extract_text(_filename, _data):
        return SimpleNamespace(
            status=ExtractionStatus.ok,
            text="Photosynthesis converts light energy into chemical energy in plants. " * 4,
            error=None,
        )

    async def fake_generate_flashcards(_source_text, num_cards):
        assert num_cards == 12
        return [
            AIGeneratedFlashcard(
                question="What does photosynthesis convert?",
                answer="It converts light energy into chemical energy.",
            )
        ]

    monkeypatch.setattr("routers.flashcards.extract_text", fake_extract_text)
    monkeypatch.setattr(ai_service, "generate_flashcards", fake_generate_flashcards)

    response = await client.post(
        "/api/flashcards/generate",
        files={"file": ("biology.txt", b"Study text")},
        headers=auth_headers(student.user),
    )

    assert response.status_code == 200
    result = response.json()
    assert result["title"] == "biology"
    assert result["card_count"] == 1

    deck = await client.get(
        f"/api/flashcards/decks/{result['id']}",
        headers=auth_headers(student.user),
    )
    assert deck.status_code == 200
    cards = deck.json()["cards"]
    assert len(cards) == 1
    assert cards[0]["question"] == "What does photosynthesis convert?"
    assert cards[0]["answer"] == "It converts light energy into chemical energy."
    assert cards[0]["is_mastered"] is False
