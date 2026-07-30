"""Nhật ký hành động của admin.

Đặc biệt quan trọng: admin đọc được toàn bộ nội dung bài đọc của người khác,
mà tarot thường chứa chuyện rất riêng tư — nên mỗi lần mở phải để lại dấu vết.
"""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import Column, String
from sqlmodel import Field, SQLModel

from app.models.base import jsonb_column, now_utc, ts_column

ACTION_CREATE_USER = "create_user"
ACTION_UPDATE_USER = "update_user"
ACTION_RESET_PASSWORD = "reset_password"
ACTION_VIEW_READING = "view_reading"


class AuditLog(SQLModel, table=True):
    __tablename__ = "audit_log"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    actor_id: uuid.UUID | None = Field(default=None, foreign_key="users.id", index=True)
    action: str = Field(sa_column=Column(String(32), nullable=False))
    target_user_id: uuid.UUID | None = Field(default=None)
    meta: dict[str, Any] = Field(default_factory=dict, sa_column=jsonb_column())
    created_at: datetime = Field(default_factory=now_utc, sa_column=ts_column(index=True))
