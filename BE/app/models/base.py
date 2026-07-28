"""Tiện ích dùng chung cho các bảng: cột thời gian, cột JSONB."""

from datetime import UTC, datetime
from typing import Any

from sqlalchemy import Column, DateTime, func, text
from sqlalchemy.dialects.postgresql import JSONB


def now_utc() -> datetime:
    return datetime.now(UTC)


def ts_column(*, index: bool = False) -> Column[Any]:
    """Cột thời gian có timezone, mặc định lấy giờ của server DB."""
    return Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        index=index,
    )


def jsonb_column(default: str = "{}") -> Column[Any]:
    """Cột JSONB không null, mặc định là object/array rỗng."""
    return Column(JSONB, nullable=False, server_default=text(f"'{default}'::jsonb"))
