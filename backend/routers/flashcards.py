import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from core.config import settings
from core.database import get_db
from core.dependencies import require_student
from core.messages import Messages, upload_message
from models.models import Flashcard, FlashcardDeck, Student, User
from models.enums import ExtractionStatus
from routers.uploads import read_within_limit
from schemas.schemas import FlashcardMasteryUpdate
from services.ai_service import ai_service
from services.document_service import extract_text

router = APIRouter(prefix="/flashcards", tags=["flashcards"])


async def _student_ids_for_user(user: User, db: AsyncSession) -> list[uuid.UUID]:
    result = await db.scalars(select(Student.id).where(Student.user_id == user.id))
    student_ids = list(result.all())
    if not student_ids:
        raise HTTPException(status_code=404, detail=Messages.NO_STUDENT_RECORD)
    return student_ids


@router.get("/decks")
async def list_decks(
    current_user: User = Depends(require_student),
    db: AsyncSession = Depends(get_db),
):
    student_ids = await _student_ids_for_user(current_user, db)
    result = await db.execute(
        select(FlashcardDeck)
        .options(selectinload(FlashcardDeck.cards))
        .where(FlashcardDeck.student_id.in_(student_ids))
        .order_by(FlashcardDeck.created_at.desc())
    )
    decks = result.scalars().unique().all()
    return [
        {
            "id": str(deck.id),
            "title": deck.title,
            "source_filename": deck.source_filename,
            "card_count": len(deck.cards),
            "mastered_count": sum(card.is_mastered for card in deck.cards),
            "created_at": deck.created_at,
        }
        for deck in decks
    ]


@router.post("/generate")
async def generate_deck(
    file: UploadFile = File(...),
    current_user: User = Depends(require_student),
    db: AsyncSession = Depends(get_db),
):
    student_ids = await _student_ids_for_user(current_user, db)
    data = await read_within_limit(file, settings.MAX_UPLOAD_BYTES)
    if data is None:
        raise HTTPException(status_code=413, detail=Messages.UPLOAD["too_large"])

    extracted = await extract_text(file.filename or "study-material", data)
    if extracted.status != ExtractionStatus.ok:
        raise HTTPException(status_code=400, detail=extracted.error or upload_message(extracted.status.value))

    if len(extracted.text.split()) < 20:
        raise HTTPException(status_code=400, detail="Add at least 20 words of study material to generate flashcards.")

    cards = await ai_service.generate_flashcards(extracted.text, num_cards=12)

    filename = (file.filename or "Study material").rsplit(".", 1)[0].strip() or "Study flashcards"
    deck = FlashcardDeck(
        student_id=student_ids[0],
        title=filename,
        source_filename=file.filename or "study-material",
        source_text=extracted.text,
    )
    db.add(deck)
    await db.flush()

    for index, card in enumerate(cards):
        db.add(Flashcard(
            deck_id=deck.id,
            question=card.question,
            answer=card.answer,
            order_index=index,
        ))

    await db.commit()
    await db.refresh(deck, attribute_names=["cards"])
    return {
        "id": str(deck.id),
        "title": deck.title,
        "source_filename": deck.source_filename,
        "card_count": len(deck.cards),
        "created_at": deck.created_at,
    }


@router.get("/decks/{deck_id}")
async def get_deck(
    deck_id: uuid.UUID,
    current_user: User = Depends(require_student),
    db: AsyncSession = Depends(get_db),
):
    student_ids = await _student_ids_for_user(current_user, db)
    result = await db.execute(
        select(FlashcardDeck)
        .options(selectinload(FlashcardDeck.cards))
        .where(FlashcardDeck.id == deck_id, FlashcardDeck.student_id.in_(student_ids))
    )
    deck = result.scalar_one_or_none()
    if deck is None:
        raise HTTPException(status_code=404, detail=Messages.FLASHCARD_DECK_NOT_FOUND)

    return {
        "id": str(deck.id),
        "title": deck.title,
        "source_filename": deck.source_filename,
        "card_count": len(deck.cards),
        "mastered_count": sum(card.is_mastered for card in deck.cards),
        "created_at": deck.created_at,
        "cards": [
            {
                "id": str(card.id),
                "question": card.question,
                "answer": card.answer,
                "is_mastered": card.is_mastered,
            }
            for card in sorted(deck.cards, key=lambda item: item.order_index)
        ],
    }


@router.patch("/decks/{deck_id}/cards/{card_id}/mastery")
async def update_card_mastery(
    deck_id: uuid.UUID,
    card_id: uuid.UUID,
    update: FlashcardMasteryUpdate,
    current_user: User = Depends(require_student),
    db: AsyncSession = Depends(get_db),
):
    student_ids = await _student_ids_for_user(current_user, db)
    result = await db.execute(
        select(Flashcard)
        .join(Flashcard.deck)
        .where(
            Flashcard.id == card_id,
            Flashcard.deck_id == deck_id,
            FlashcardDeck.student_id.in_(student_ids),
        )
    )
    card = result.scalar_one_or_none()
    if card is None:
        raise HTTPException(status_code=404, detail=Messages.FLASHCARD_NOT_FOUND)

    card.is_mastered = update.is_mastered
    await db.commit()
    return {"id": str(card.id), "is_mastered": card.is_mastered}


@router.delete("/decks/{deck_id}")
async def delete_deck(
    deck_id: uuid.UUID,
    current_user: User = Depends(require_student),
    db: AsyncSession = Depends(get_db),
):
    student_ids = await _student_ids_for_user(current_user, db)
    result = await db.execute(
        select(FlashcardDeck).where(
            FlashcardDeck.id == deck_id,
            FlashcardDeck.student_id.in_(student_ids),
        )
    )
    deck = result.scalar_one_or_none()
    if deck is None:
        raise HTTPException(status_code=404, detail=Messages.FLASHCARD_DECK_NOT_FOUND)

    await db.delete(deck)
    await db.commit()
    return {"deleted": True}
