"""Kiểu dữ liệu vào/ra của các endpoint xác thực."""

import uuid
from typing import Any

from pydantic import BaseModel, Field


class LoginIn(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=256)


class UserOut(BaseModel):
    id: uuid.UUID
    username: str
    role: str
    display_name: str | None
    must_change_password: bool
    is_active: bool
    # Hai cờ để frontend biết cache ảnh đại diện trong localStorage còn dùng được
    # không — bản thân ảnh KHÔNG đi kèm ở đây, nó nặng và chỉ cần lúc đăng nhập.
    avatar_version: int = 0
    has_avatar: bool = False

    @classmethod
    def from_user(cls, user: Any) -> "UserOut":  # app.models.user.User
        return cls(
            id=user.id,
            username=user.username,
            role=user.role,
            display_name=user.display_name,
            must_change_password=user.must_change_password,
            is_active=user.is_active,
            avatar_version=user.avatar_version,
            has_avatar=user.has_avatar,
        )


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserOut


class ChangePasswordIn(BaseModel):
    old_password: str = Field(min_length=1, max_length=256)
    new_password: str = Field(min_length=8, max_length=256)
