"""Từng lượt lời trong một cuộc hội thoại (= một Reading).

`content` lưu ĐÚNG chuỗi đã gửi cho model, kể cả các khối chỉ dẫn nhiệm vụ
(`visible=False`), để có thể replay chính xác. Frontend chỉ hiển thị các bản
ghi `visible=True`.
"""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import Column, Integer, String, Text, UniqueConstraint
from sqlmodel import Field, SQLModel

from app.models.base import jsonb_column, now_utc, ts_column

PHASE_KHAI_MO = "khai_mo"
PHASE_LUAN_GIAI = "luan_giai"
PHASE_CHAT = "chat"


class Message(SQLModel, table=True):
    __tablename__ = "messages"
    __table_args__ = (UniqueConstraint("reading_id", "seq", name="uq_message_reading_seq"),)

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    reading_id: uuid.UUID = Field(foreign_key="readings.id", index=True)
    seq: int = Field(sa_column=Column(Integer, nullable=False))

    role: str = Field(sa_column=Column(String(16), nullable=False))  # user | assistant
    phase: str = Field(sa_column=Column(String(16), nullable=False))
    # ĐÚNG chuỗi đã gửi cho model — không bao giờ được sửa, nếu không thì replay
    # sẽ lệch byte và mất sạch prefix cache của DeepSeek.
    content: str = Field(sa_column=Column(Text, nullable=False))
    # Bản dành cho người đọc, khi `content` là khối chỉ dẫn đã bọc quanh câu hỏi.
    # Ví dụ pha chat: content = template 22_task_chat đã render, display_text =
    # đúng câu người dùng gõ. Rỗng thì UI hiển thị luôn `content`.
    display_text: str | None = Field(default=None, sa_column=Column(Text))
    visible: bool = Field(default=True, nullable=False)

    model: str | None = Field(default=None, sa_column=Column(String(64)))
    finish_reason: str | None = Field(default=None, sa_column=Column(String(32)))
    usage: dict[str, Any] = Field(default_factory=dict, sa_column=jsonb_column())
    latency_ms: int | None = Field(default=None)
    error: str | None = Field(default=None, sa_column=Column(Text))

    created_at: datetime = Field(default_factory=now_utc, sa_column=ts_column())
