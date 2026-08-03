"""Tài khoản người dùng. KHÔNG có tự đăng ký — chỉ admin tạo được."""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Integer, String, text
from sqlmodel import Field, SQLModel

from app.models.base import now_utc, ts_column

# role: 'admin' | 'user'  (để dạng str cho khỏi phải migrate enum của Postgres)
ROLE_ADMIN = "admin"
ROLE_USER = "user"


class User(SQLModel, table=True):
    __tablename__ = "users"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    # Luôn lưu chữ thường — chuẩn hoá ở tầng service trước khi ghi.
    username: str = Field(sa_column=Column(String(64), unique=True, nullable=False, index=True))
    password_hash: str = Field(sa_column=Column(String(255), nullable=False))
    role: str = Field(default=ROLE_USER, sa_column=Column(String(16), nullable=False))
    is_active: bool = Field(default=True, nullable=False)
    must_change_password: bool = Field(default=True, nullable=False)
    display_name: str | None = Field(default=None, sa_column=Column(String(120)))

    created_by_id: uuid.UUID | None = Field(default=None, foreign_key="users.id")
    created_at: datetime = Field(default_factory=now_utc, sa_column=ts_column())
    last_login_at: datetime | None = Field(
        default=None, sa_column=Column(DateTime(timezone=True))
    )

    # Chống dò mật khẩu — nằm ngay trong bảng nên hoạt động xuyên nhiều replica,
    # không cần Redis.
    failed_login_count: int = Field(default=0, nullable=False)
    locked_until: datetime | None = Field(
        default=None, sa_column=Column(DateTime(timezone=True))
    )

    # Số lượt bốc bài tối đa mỗi ngày của RIÊNG người này.
    #   None → dùng mặc định hệ thống (settings.MAX_READINGS_PER_DAY)
    #   0    → khoá hẳn việc bốc bài, nhưng vẫn xem lại được lịch sử
    # Chỉ quản trị viên đổi được.
    daily_limit: int | None = Field(default=None)

    # Ảnh đại diện nằm ở bảng user_avatars; đây chỉ là hai cờ nhỏ đi kèm UserOut.
    # avatar_version TĂNG ĐƠN ĐIỆU, không bao giờ giảm — frontend cache ảnh trong
    # localStorage và trình duyệt cache URL ảnh vĩnh viễn, nên phải có một con số
    # đổi mỗi lần ảnh đổi thì cả hai lớp cache mới chịu tải lại.
    avatar_version: int = Field(
        default=0, sa_column=Column(Integer, nullable=False, server_default=text("0"))
    )
    has_avatar: bool = Field(
        default=False,
        sa_column=Column(Boolean, nullable=False, server_default=text("false")),
    )

    @property
    def is_admin(self) -> bool:
        return self.role == ROLE_ADMIN
