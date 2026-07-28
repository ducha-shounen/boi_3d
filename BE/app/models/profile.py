"""Hồ sơ cá nhân — nguồn dữ liệu để bài đọc được cá nhân hoá.

Mọi trường đều tuỳ chọn. Quan trọng nhất với tiếng Việt là cặp xưng hô
(`pronoun_self` / `pronoun_reader`): thiếu nó thì bài đọc xưng hô sai và mất
hết sự thân mật.
"""

import uuid
from datetime import date, datetime

from sqlalchemy import Column, Date, String, Text
from sqlmodel import Field, SQLModel

from app.models.base import jsonb_column, now_utc, ts_column

# Cặp xưng hô: (người hỏi tự xưng, gọi người đọc bài là)
PRONOUN_PAIRS: list[tuple[str, str, str]] = [
    ("ban-minh", "bạn", "mình"),
    ("em-chi", "em", "chị"),
    ("em-anh", "em", "anh"),
    ("toi-ban", "tôi", "bạn"),
    ("con-thay", "con", "thầy"),
]

FOCUS_AREAS = [
    "tinh-cam",
    "su-nghiep",
    "tai-chinh",
    "suc-khoe",
    "gia-dinh",
    "hoc-hanh",
    "ban-than",
]


class Profile(SQLModel, table=True):
    __tablename__ = "profiles"

    user_id: uuid.UUID = Field(foreign_key="users.id", primary_key=True)

    display_name: str | None = Field(default=None, sa_column=Column(String(120)))
    birth_date: date | None = Field(default=None, sa_column=Column(Date))
    birth_time: str | None = Field(default=None, sa_column=Column(String(5)))  # "HH:MM"
    birth_place: str | None = Field(default=None, sa_column=Column(String(120)))
    gender: str | None = Field(default=None, sa_column=Column(String(24)))

    # Khoá trong PRONOUN_PAIRS, ví dụ "ban-minh".
    pronoun_pair: str | None = Field(default=None, sa_column=Column(String(24)))

    relationship_status: str | None = Field(default=None, sa_column=Column(String(48)))
    occupation: str | None = Field(default=None, sa_column=Column(String(120)))

    focus_areas: list[str] = Field(default_factory=list, sa_column=jsonb_column("[]"))
    avoid_topics: list[str] = Field(default_factory=list, sa_column=jsonb_column("[]"))

    tone_pref: str = Field(default="am-ap", sa_column=Column(String(24), nullable=False))
    depth_pref: str = Field(default="vua", sa_column=Column(String(16), nullable=False))
    belief_stance: str = Field(
        default="tham-khao", sa_column=Column(String(16), nullable=False)
    )

    notes: str | None = Field(default=None, sa_column=Column(Text))

    updated_at: datetime = Field(default_factory=now_utc, sa_column=ts_column())
