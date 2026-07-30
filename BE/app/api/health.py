"""Kiểm tra sức khoẻ hệ thống — dùng để soi nhanh lúc dev và lúc deploy."""

from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.settings import settings
from app.tarot.deck import get_deck

router = APIRouter(tags=["meta"])


@router.get("/health")
async def health(session: AsyncSession = Depends(get_session)) -> dict[str, Any]:
    db_ok = True
    db_error: str | None = None
    try:
        await session.execute(text("SELECT 1"))
    except Exception as exc:  # noqa: BLE001 — health check phải luôn trả lời được
        db_ok = False
        db_error = str(exc)[:200]

    deck_hash: str | None = None
    deck_error: str | None = None
    try:
        deck_hash = get_deck().hash
    except Exception as exc:  # noqa: BLE001
        deck_error = str(exc)[:200]

    return {
        "ok": db_ok and deck_hash is not None,
        "db": db_ok,
        "db_error": db_error,
        "env": settings.ENV,
        "deepseek_configured": settings.deepseek_configured,
        "prompt_version": settings.PROMPT_VERSION,
        # prompt_hash được điền ở P3 khi đã có prompt registry.
        "prompt_hash": None,
        "deck_hash": deck_hash,
        "deck_error": deck_error,
    }
