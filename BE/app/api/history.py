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
from app.tarot.deck import lay_deck

router = APIRouter(prefix="/tarot", tags=["lich-su"])


class LaTomTat(BaseModel):
    position: str
    card_id: str
    name: str
    orientation: str


class LuotTomTat(BaseModel):
    id: uuid.UUID
    created_at: datetime
    question: str
    intent: str | None
    status: str
    cards: list[LaTomTat]


class TrangLichSu(BaseModel):
    items: list[LuotTomTat]
    # Con trỏ trang kế — dùng created_at nên không lệch khi có bản ghi mới chèn vào.
    next_cursor: str | None


def _tom_tat_la(cards: list[dict[str, Any]]) -> list[LaTomTat]:
    deck = lay_deck()
    return [
        LaTomTat(
            position=c["position"],
            card_id=c["card_id"],
            name=(deck.lay(c["card_id"]) or {}).get("name", c["card_id"]),
            orientation=c["orientation"],
        )
        for c in cards
    ]


@router.get("/readings", response_model=TrangLichSu)
async def danh_sach(
    user: ActiveUser,
    session: DbSession,
    limit: int = Query(default=20, ge=1, le=50),
    cursor: str | None = None,
    intent: str | None = None,
) -> TrangLichSu:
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
    con_nua = len(rows) > limit
    rows = rows[:limit]

    return TrangLichSu(
        items=[
            LuotTomTat(
                id=r.id,
                created_at=r.created_at,
                question=r.question,
                intent=r.intent,
                status=r.status,
                cards=_tom_tat_la(r.cards),
            )
            for r in rows
        ],
        next_cursor=rows[-1].created_at.isoformat() if con_nua and rows else None,
    )


class LoiThoai(BaseModel):
    id: uuid.UUID
    seq: int
    role: str
    phase: str
    content: str
    created_at: datetime


class ChiTietLuot(LuotTomTat):
    seed_hex: str
    algo_version: str
    shuffle_log: dict[str, Any]
    prompt_version: str
    model: str | None
    token_usage: dict[str, Any]
    flags: dict[str, Any]
    messages: list[LoiThoai]


@router.get("/readings/{reading_id}", response_model=ChiTietLuot)
async def chi_tiet(
    reading_id: uuid.UUID, user: ActiveUser, session: DbSession
) -> ChiTietLuot:
    r = await session.get(Reading, reading_id)
    if r is None or r.user_id != user.id:
        raise HTTPException(status_code=404, detail="Không tìm thấy lượt xem bài.")

    tin = list(
        (
            await session.execute(
                select(Message)
                .where(Message.reading_id == r.id, Message.visible.is_(True))
                .order_by(Message.seq)
            )
        ).scalars().all()
    )

    return ChiTietLuot(
        id=r.id,
        created_at=r.created_at,
        question=r.question,
        intent=r.intent,
        status=r.status,
        cards=_tom_tat_la(r.cards),
        seed_hex=r.seed_hex,
        algo_version=r.algo_version,
        shuffle_log=r.shuffle_log,
        prompt_version=r.prompt_version,
        model=r.model,
        token_usage=r.token_usage,
        flags=r.flags,
        messages=[
            LoiThoai(
                id=m.id,
                seq=m.seq,
                role=m.role,
                phase=m.phase,
                # display_text là bản cho người đọc (pha chat); content là chuỗi
                # đã gửi cho model.
                content=m.display_text or m.content,
                created_at=m.created_at,
            )
            for m in tin
        ],
    )


@router.delete("/readings/{reading_id}", status_code=204)
async def xoa(reading_id: uuid.UUID, user: ActiveUser, session: DbSession) -> None:
    r = await session.get(Reading, reading_id)
    if r is None or r.user_id != user.id:
        raise HTTPException(status_code=404, detail="Không tìm thấy lượt xem bài.")

    # Xoá lời thoại trước vì có khoá ngoại trỏ tới reading.
    for m in (
        await session.execute(select(Message).where(Message.reading_id == r.id))
    ).scalars().all():
        await session.delete(m)
    await session.delete(r)
    await session.commit()
