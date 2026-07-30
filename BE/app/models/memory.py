"""Ký ức dài hạn của từng người dùng.

Gần như mọi trường được cập nhật bằng Python thuần (miễn phí) ngay trong
request. Riêng `rolling_summary` cần một lời gọi LLM rẻ, chạy nền và KHÔNG
chạy sau mỗi lượt — xem `app/ai/memory.py`.
"""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import Column, DateTime, Text
from sqlmodel import Field, SQLModel

from app.models.base import jsonb_column, now_utc, ts_column


class UserMemory(SQLModel, table=True):
    __tablename__ = "user_memory"

    user_id: uuid.UUID = Field(foreign_key="users.id", primary_key=True)

    rolling_summary: str | None = Field(default=None, sa_column=Column(Text))

    # {card_id: {"count": int, "upright": int, "reversed": int, "last_seen": iso}}
    card_stats: dict[str, Any] = Field(default_factory=dict, sa_column=jsonb_column())
    # {intent: số lần}
    recurring_themes: dict[str, Any] = Field(default_factory=dict, sa_column=jsonb_column())
    # Tối đa 3 chuỗi ngắn: chuyện còn dang dở người dùng từng hỏi.
    open_threads: list[str] = Field(default_factory=list, sa_column=jsonb_column("[]"))

    readings_count: int = Field(default=0, nullable=False)
    # Lượt cuối đã gộp vào rolling_summary. Nhờ nó việc tóm tắt là idempotent:
    # background task bị scale-to-zero giết giữa chừng thì lần sau chạy bù là lành.
    summarized_through_id: uuid.UUID | None = Field(default=None)
    summarized_at: datetime | None = Field(
        default=None, sa_column=Column(DateTime(timezone=True))
    )

    updated_at: datetime = Field(default_factory=now_utc, sa_column=ts_column())
