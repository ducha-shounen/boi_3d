"""Refresh token — lưu dạng băm, xoay vòng mỗi lần dùng."""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, String
from sqlmodel import Field, SQLModel

from app.models.base import now_utc, ts_column


class RefreshToken(SQLModel, table=True):
    __tablename__ = "refresh_tokens"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="users.id", index=True)
    # sha256 của token gốc. Token gốc chỉ tồn tại trong cookie của người dùng.
    token_hash: str = Field(sa_column=Column(String(64), unique=True, nullable=False, index=True))

    expires_at: datetime = Field(sa_column=Column(DateTime(timezone=True), nullable=False))
    revoked_at: datetime | None = Field(default=None, sa_column=Column(DateTime(timezone=True)))
    # Trỏ tới token thay thế nó. Nếu một token ĐÃ bị thay thế mà vẫn được dùng
    # lại → có kẻ đánh cắp → thu hồi cả chuỗi.
    replaced_by_id: uuid.UUID | None = Field(default=None)

    user_agent: str | None = Field(default=None, sa_column=Column(String(255)))
    created_at: datetime = Field(default_factory=now_utc, sa_column=ts_column())
