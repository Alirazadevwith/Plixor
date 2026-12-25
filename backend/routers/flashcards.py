import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from core.config import settings
from core.database import get_db
from core.dependencies import get_current_student
from core.messages import Messages, upload_message
from models.models import Flashcard, FlashcardDeck, Student
from models.enums import ExtractionStatus
from routers.uploads import read_within_limit
from services.ai_service import ai_service
from services.document_service import extract_text

router = APIRouter(prefix="/flashcards", tags=["flashcards"])


@router.get("/decks")
async def list_decks(
    student: Student = Depends(get_current_student),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(FlashcardDeck)
        .options(selectinload(FlashcardDeck.cards))
        .where(FlashcardDeck.student_id == student.id)
        .order_by(FlashcardDeck.created_at.desc())
    )
    decks = result.scalars().unique().all()
    return [
        {
            "id": str(deck.id),
            "title": deck.title,
            "source_filename": deck.source_filename,
            "card_count": len(deck.cards),
            "created_at": deck.created_at,
        }
        for deck in decks
    ]


@router.post("/generate")
async def generate_deck(
    file: UploadFile = File(...),
    student: Student = Depends(get_current_student),
    db: AsyncSession = Depends(get_db),
):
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
        student_id=student.id,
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
    student: Student = Depends(get_current_student),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(FlashcardDeck)
        .options(selectinload(FlashcardDeck.cards))
        .where(FlashcardDeck.id == deck_id, FlashcardDeck.student_id == student.id)
    )
    deck = result.scalar_one_or_none()
    if deck is None:
        raise HTTPException(status_code=404, detail=Messages.FLASHCARD_DECK_NOT_FOUND)

    return {
        "id": str(deck.id),
        "title": deck.title,
        "source_filename": deck.source_filename,
        "created_at": deck.created_at,
        "cards": [
            {"id": str(card.id), "question": card.question, "answer": card.answer}
            for card in sorted(deck.cards, key=lambda item: item.order_index)
        ],
    }


@router.delete("/decks/{deck_id}")
async def delete_deck(
    deck_id: uuid.UUID,
    student: Student = Depends(get_current_student),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(FlashcardDeck).where(
            FlashcardDeck.id == deck_id,
            FlashcardDeck.student_id == student.id,
        )
    )
    deck = result.scalar_one_or_none()
    if deck is None:
        raise HTTPException(status_code=404, detail=Messages.FLASHCARD_DECK_NOT_FOUND)

    await db.delete(deck)
    await db.commit()
    return {"deleted": True}
