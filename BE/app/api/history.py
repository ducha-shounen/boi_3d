"""Lịch sử các lượt xem bài của chính người dùng."""

import uuid
from datetime import datetime
from typing import Any

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select

from app.core.deps import ActiveUser, DbSession
from app.models.message import Message
from app.models.reading import Reading
from app.services import reading_service as rs
from app.tarot.deck import get_deck

router = APIRouter(prefix="/tarot", tags=["history"])


class CardSummary(BaseModel):
    position: str
    card_id: str
    name: str
    orientation: str


class ReadingSummary(BaseModel):
    id: uuid.UUID
    created_at: datetime
    question: str
    intent: str | None
    status: str
    cards: list[CardSummary]


class ReadingHistoryPage(BaseModel):
    items: list[ReadingSummary]
    # Con trỏ trang kế — dùng created_at nên không lệch khi có bản ghi mới chèn vào.
    next_cursor: str | None


def _summarize_cards(cards: list[dict[str, Any]]) -> list[CardSummary]:
    deck = get_deck()
    return [
        CardSummary(
            position=c["position"],
            card_id=c["card_id"],
            name=(deck.get(c["card_id"]) or {}).get("name", c["card_id"]),
            orientation=c["orientation"],
        )
        for c in cards
    ]


@router.get("/readings", response_model=ReadingHistoryPage)
async def list_readings(
    user: ActiveUser,
    session: DbSession,
    limit: int = Query(default=20, ge=1, le=50),
    cursor: str | None = None,
    intent: str | None = None,
) -> ReadingHistoryPage:
    q = select(Reading).where(Reading.user_id == user.id)
    if intent:
        q = q.where(Reading.intent == intent)
    if cursor:
        try:
            q = q.where(Reading.created_at < datetime.fromisoformat(cursor))
        except ValueError:
            raise HTTPException(status_code=400, detail="Con trỏ trang không hợp lệ.") from None

    # Lấy dư một bản ghi để biết còn trang sau hay không.
    rows = list(
        (
            await session.execute(q.order_by(Reading.created_at.desc()).limit(limit + 1))
        ).scalars().all()
    )
    has_more = len(rows) > limit
    rows = rows[:limit]

    return ReadingHistoryPage(
        items=[
            ReadingSummary(
                id=r.id,
                created_at=r.created_at,
                question=r.question,
                intent=r.intent,
                status=r.status,
                cards=_summarize_cards(r.cards),
            )
            for r in rows
        ],
        next_cursor=rows[-1].created_at.isoformat() if has_more and rows else None,
    )


class HistoryMessageOut(BaseModel):
    id: uuid.UUID
    seq: int
    role: str
    phase: str
    content: str
    created_at: datetime


class ReadingDetail(ReadingSummary):
    seed_hex: str
    algo_version: str
    shuffle_log: dict[str, Any]
    prompt_version: str
    model: str | None
    token_usage: dict[str, Any]
    flags: dict[str, Any]
    messages: list[HistoryMessageOut]


@router.get("/readings/{reading_id}", response_model=ReadingDetail)
async def get_reading_detail(
    reading_id: uuid.UUID, user: ActiveUser, session: DbSession
) -> ReadingDetail:
    r = await rs.get_owned_reading(session, reading_id, user)

    messages = list(
        (
            await session.execute(
                select(Message)
                .where(Message.reading_id == r.id, Message.visible.is_(True))
                .order_by(Message.seq)
            )
        ).scalars().all()
    )

    return ReadingDetail(
        id=r.id,
        created_at=r.created_at,
        question=r.question,
        intent=r.intent,
        status=r.status,
        cards=_summarize_cards(r.cards),
        seed_hex=r.seed_hex,
        algo_version=r.algo_version,
        shuffle_log=r.shuffle_log,
        prompt_version=r.prompt_version,
        model=r.model,
        token_usage=r.token_usage,
        flags=r.flags,
        messages=[
            HistoryMessageOut(
                id=m.id,
                seq=m.seq,
                role=m.role,
                phase=m.phase,
                # display_text là bản cho người đọc (pha chat); content là chuỗi
                # đã gửi cho model.
                content=m.display_text or m.content,
                created_at=m.created_at,
            )
            for m in messages
        ],
    )


@router.delete("/readings/{reading_id}", status_code=204)
async def delete_reading(reading_id: uuid.UUID, user: ActiveUser, session: DbSession) -> None:
    r = await rs.get_owned_reading(session, reading_id, user)

    # Xoá lời thoại trước vì có khoá ngoại trỏ tới reading.
    for m in (
        await session.execute(select(Message).where(Message.reading_id == r.id))
    ).scalars().all():
        await session.delete(m)
    await session.delete(r)
    await session.commit()
