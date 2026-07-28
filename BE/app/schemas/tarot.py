"""Kiểu dữ liệu vào/ra của luồng xem bài."""

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

# Frontend giới hạn 160 ký tự, backend vẫn phải tự bảo vệ mình.
DAI_CAU_HOI_TOI_DA = 300


class EntropyIn(BaseModel):
    """Nguyên liệu ngẫu nhiên do người dùng góp vào lúc xáa bài."""

    # [[x, y, t_ms], ...] — đường di chuột. Rỗng cũng không sao.
    points: list[list[int]] = Field(default_factory=list)
    client_nonce: str = Field(default="", max_length=128)
    client_ts: int | None = None
    source: str = Field(default="", max_length=32)


class BocBaiIn(BaseModel):
    question: str = Field(min_length=1, max_length=DAI_CAU_HOI_TOI_DA)
    entropy: EntropyIn = Field(default_factory=EntropyIn)

    @field_validator("question")
    @classmethod
    def khong_de_trong(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Câu hỏi không được để trống.")
        return v


class LaBocOut(BaseModel):
    position: str
    card_id: str
    orientation: Literal["upright", "reversed"]


class BocBaiOut(BaseModel):
    reading_id: uuid.UUID
    created_at: datetime
    question: str
    intent: str | None
    cards: list[LaBocOut]
    seed_hex: str
    algo_version: str
    shuffle_log: dict[str, Any]
    deck_hash: str | None
    status: str


class HoiTiepIn(BaseModel):
    content: str = Field(min_length=1, max_length=1000)

    @field_validator("content")
    @classmethod
    def khong_de_trong(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Câu hỏi không được để trống.")
        return v


class TinNhanOut(BaseModel):
    id: uuid.UUID
    seq: int
    role: str
    phase: str
    # Bản dành cho người đọc: display_text nếu có, không thì content.
    content: str
    created_at: datetime
    model: str | None = None
    finish_reason: str | None = None

    @classmethod
    def tu_model(cls, m: Any) -> "TinNhanOut":
        return cls(
            id=m.id,
            seq=m.seq,
            role=m.role,
            phase=m.phase,
            content=m.display_text or m.content,
            created_at=m.created_at,
            model=m.model,
            finish_reason=m.finish_reason,
        )


class KiemChungOut(BaseModel):
    reading_id: uuid.UUID
    seed_hex: str
    algo_version: str
    stored: list[LaBocOut]
    recomputed: list[LaBocOut]
    match: bool
    # Dẫn lại seed từ nguyên liệu đã lưu — chứng minh cả phép băm cũng đúng.
    seed_match: bool
