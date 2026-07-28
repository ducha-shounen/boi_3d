"""Kiểu dữ liệu cho khu vực quản trị."""

import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class TaoUserIn(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    display_name: str | None = Field(default=None, max_length=120)
    # Bỏ trống thì hệ thống tự sinh mật khẩu tạm.
    password: str | None = Field(default=None, min_length=8, max_length=256)
    role: str = Field(default="user", pattern="^(admin|user)$")


class SuaUserIn(BaseModel):
    display_name: str | None = Field(default=None, max_length=120)
    is_active: bool | None = None
    role: str | None = Field(default=None, pattern="^(admin|user)$")
    # Hạn mức bốc bài mỗi ngày của riêng người này.
    #   bỏ trống  → không đổi
    #   -1        → quay về mặc định hệ thống (lưu NULL trong DB)
    #   0         → khoá bốc bài
    #   1..200    → hạn mức riêng
    daily_limit: int | None = Field(default=None, ge=-1, le=200)


class UserAdminOut(BaseModel):
    id: uuid.UUID
    username: str
    display_name: str | None
    role: str
    is_active: bool
    must_change_password: bool
    created_at: datetime
    last_login_at: datetime | None
    locked_until: datetime | None
    readings_count: int = 0
    # None = đang theo mặc định hệ thống.
    daily_limit: int | None = None
    # Hạn mức thực tế đang áp dụng + số lượt đã dùng hôm nay.
    gioi_han_hieu_luc: int = 0
    da_dung_hom_nay: int = 0


class MatKhauMoiOut(BaseModel):
    user: UserAdminOut
    # Chỉ hiện MỘT LẦN ngay sau khi tạo/reset — hệ thống không lưu bản thô.
    password: str
