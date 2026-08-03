"""Ảnh đại diện, lưu thẳng dạng data URI base64.

Để riêng một bảng chứ không nhét vào `users`: get_current_user nạp cả hàng
`users` ở mọi request có xác thực, còn ảnh thì chỉ cần lúc đăng nhập.
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, String, Text
from sqlmodel import Field, SQLModel

from app.models.base import now_utc, ts_column


class UserAvatar(SQLModel, table=True):
    __tablename__ = "user_avatars"

    user_id: uuid.UUID = Field(foreign_key="users.id", primary_key=True)
    data_url: str = Field(sa_column=Column(Text, nullable=False))
    mime: str = Field(sa_column=Column(String(32), nullable=False))
    byte_size: int = Field(nullable=False)
    updated_at: datetime = Field(default_factory=now_utc, sa_column=ts_column())
