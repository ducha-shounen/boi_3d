"""Một lượt xem bài. ĐỒNG THỜI LÀ một cuộc hội thoại.

Khai mở → luận giải → hỏi tiếp đều thuộc cùng một `Reading`. Người dùng bốc
lượt mới = tạo bản ghi `Reading` mới, không có bảng "conversation" riêng.
"""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import Column, String, Text
from sqlmodel import Field, SQLModel

from app.models.base import jsonb_column, now_utc, ts_column

# status: 'drawing' → 'opened' (đã khai mở) → 'read' (đã luận giải) | 'error'
STATUS_DRAWING = "drawing"
STATUS_OPENED = "opened"
STATUS_READ = "read"
STATUS_ERROR = "error"


class Reading(SQLModel, table=True):
    __tablename__ = "readings"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="users.id", index=True)
    created_at: datetime = Field(default_factory=now_utc, sa_column=ts_column(index=True))

    question: str = Field(sa_column=Column(Text, nullable=False))
    # CHỈ để thống kê/lọc, KHÔNG dùng lái prompt — nhãn sai sẽ hỏng bài đọc.
    intent: str | None = Field(default=None, sa_column=Column(String(32)))
    title: str | None = Field(default=None, sa_column=Column(String(160)))

    # Bốc bài: đủ để tái lập chính xác 3 lá đã ra.
    seed_hex: str = Field(sa_column=Column(String(64), nullable=False))
    # Nguyên liệu dẫn hạt giống, gồm cả server_nonce + server_ts_ns.
    entropy: dict[str, Any] = Field(default_factory=dict, sa_column=jsonb_column())
    algo_version: str = Field(default="shuffle-v1", sa_column=Column(String(24), nullable=False))
    # {riffle_count, half_flip_count, cut_points, final_cut_point, total_cards}
    shuffle_log: dict[str, Any] = Field(default_factory=dict, sa_column=jsonb_column())
    # [{position, card_id, orientation}] — BẤT BIẾN sau khi ghi.
    cards: list[dict[str, Any]] = Field(default_factory=list, sa_column=jsonb_column("[]"))

    # Ngữ cảnh AI: đủ để tái lập chính xác prompt đã gửi.
    prompt_version: str = Field(default="v1", sa_column=Column(String(16), nullable=False))
    prompt_hash: str | None = Field(default=None, sa_column=Column(String(32)))
    deck_hash: str | None = Field(default=None, sa_column=Column(String(64)))
    model: str | None = Field(default=None, sa_column=Column(String(64)))
    # Ảnh chụp hồ sơ + ký ức tại thời điểm tạo lượt. Nhờ nó mà người dùng sửa
    # hồ sơ giữa chừng không phá prefix cache và không đổi giọng giữa hội thoại.
    context_snapshot: dict[str, Any] = Field(default_factory=dict, sa_column=jsonb_column())

    status: str = Field(default=STATUS_DRAWING, sa_column=Column(String(16), nullable=False))
    # Cờ rào chắn: {"sensitive": [...], "post_check": [...]}
    flags: dict[str, Any] = Field(default_factory=dict, sa_column=jsonb_column())
    token_usage: dict[str, Any] = Field(default_factory=dict, sa_column=jsonb_column())

    def add_flags(self, key: str, values: list[str]) -> None:
        """Hợp nhất cờ vào `flags[key]`.

        Phải tạo dict MỚI rồi gán lại: SQLAlchemy không phát hiện thay đổi
        in-place bên trong cột JSONB nên sửa tại chỗ sẽ không được ghi xuống DB.
        """
        merged = dict(self.flags or {})
        merged[key] = sorted(set(merged.get(key, [])) | set(values))
        self.flags = merged
