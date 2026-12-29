from models.models import Flashcard, FlashcardDeck
from tests.conftest import auth_headers


async def test_student_can_mark_flashcard_mastered_and_see_deck_progress(
    client, db, make_student
):
    student = await make_student()
    deck = FlashcardDeck(
        user_id=student.user_id,
        title="Study deck",
        source_filename="study.pdf",
        source_text="A sufficiently long source text for a study deck.",
    )
    db.add(deck)
    await db.flush()
    cards = [
        Flashcard(
            deck_id=deck.id,
            question=f"Question {index}",
            answer=f"Answer {index}",
            order_index=index,
        )
        for index in range(3)
    ]
    db.add_all(cards)
    await db.flush()

    response = await client.patch(
        f"/api/flashcards/decks/{deck.id}/cards/{cards[0].id}/mastery",
        headers=auth_headers(student.user),
        json={"is_mastered": True},
    )

    assert response.status_code == 200
    assert response.json()["is_mastered"] is True

    deck_list = await client.get(
        "/api/flashcards/decks", headers=auth_headers(student.user)
    )
    assert deck_list.status_code == 200
    assert deck_list.json()[0]["mastered_count"] == 1
    assert deck_list.json()[0]["card_count"] == 3

    deck_detail = await client.get(
        f"/api/flashcards/decks/{deck.id}", headers=auth_headers(student.user)
    )
    assert deck_detail.status_code == 200
    mastered_card = next(
        card for card in deck_detail.json()["cards"] if card["id"] == str(cards[0].id)
    )
    assert mastered_card["is_mastered"] is True


async def test_student_cannot_change_another_students_flashcard_mastery(
    client, db, make_student
):
    owner = await make_student()
    other_student = await make_student()
    deck = FlashcardDeck(
        user_id=owner.user_id,
        title="Private deck",
        source_filename="private.pdf",
        source_text="A sufficiently long source text for a study deck.",
    )
    db.add(deck)
    await db.flush()
    card = Flashcard(
        deck_id=deck.id,
        question="Question",
        answer="Answer",
        order_index=0,
    )
    db.add(card)
    await db.flush()

    response = await client.patch(
        f"/api/flashcards/decks/{deck.id}/cards/{card.id}/mastery",
        headers=auth_headers(other_student.user),
        json={"is_mastered": True},
    )

    assert response.status_code == 404
