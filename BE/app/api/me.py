"""Hồ sơ cá nhân và "vũ trụ nhớ gì về bạn".

Minh bạch là một phần của thiết kế: người dùng xem được toàn bộ ký ức hệ thống
đang giữ về mình, và xoá sạch được bất cứ lúc nào.
"""

from datetime import date, datetime
from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field, field_validator

from app.ai import memory as mem
from app.core.deps import ActiveUser, DbSession
from app.models.memory import UserMemory
from app.models.profile import FOCUS_AREAS, PRONOUN_PAIRS, Profile
from app.services import quota

router = APIRouter(prefix="/me", tags=["profile"])

_PRONOUN_PAIR_KEYS = [k for k, _, _ in PRONOUN_PAIRS]


class ProfileIn(BaseModel):
    display_name: str | None = Field(default=None, max_length=120)
    birth_date: date | None = None
    birth_time: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    birth_place: str | None = Field(default=None, max_length=120)
    gender: str | None = Field(default=None, max_length=24)
    pronoun_pair: str | None = None
    relationship_status: str | None = Field(default=None, max_length=48)
    occupation: str | None = Field(default=None, max_length=120)
    focus_areas: list[str] = Field(default_factory=list)
    avoid_topics: list[str] = Field(default_factory=list)
    tone_pref: str = Field(default="warm", pattern="^(warm|direct|mystical)$")
    depth_pref: str = Field(default="medium", pattern="^(short|medium|deep)$")
    belief_stance: str = Field(
        default="reflective", pattern="^(reflective|believer|skeptic)$"
    )
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("pronoun_pair")
    @classmethod
    def valid_pronoun_pair(cls, v: str | None) -> str | None:
        if v is not None and v not in _PRONOUN_PAIR_KEYS:
            raise ValueError(f"Cặp xưng hô không hợp lệ. Chọn một trong: {_PRONOUN_PAIR_KEYS}")
        return v

    @field_validator("focus_areas")
    @classmethod
    def valid_focus_areas(cls, v: list[str]) -> list[str]:
        invalid = [x for x in v if x not in FOCUS_AREAS]
        if invalid:
            raise ValueError(f"Chủ đề không hợp lệ: {invalid}")
        return v[:7]

    @field_validator("avoid_topics")
    @classmethod
    def cap_avoid_topics(cls, v: list[str]) -> list[str]:
        return [x[:60] for x in v[:10]]


class ProfileOut(ProfileIn):
    pass


class ProfileOptionsOut(BaseModel):
    """Danh sách lựa chọn cho form — để frontend khỏi hard-code."""

    pronoun_pairs: list[dict[str, str]]
    focus_areas: list[str]


@router.get("/profile/options", response_model=ProfileOptionsOut)
async def get_profile_options() -> ProfileOptionsOut:
    return ProfileOptionsOut(
        pronoun_pairs=[
            {"key": k, "label": f"{asker} – {reader}"}
            for k, asker, reader in PRONOUN_PAIRS
        ],
        focus_areas=FOCUS_AREAS,
    )


@router.get("/profile", response_model=ProfileOut)
async def get_profile(user: ActiveUser, session: DbSession) -> ProfileOut:
    p = await session.get(Profile, user.id)
    if p is None:
        return ProfileOut(display_name=user.display_name)
    return ProfileOut(
        display_name=p.display_name,
        birth_date=p.birth_date,
        birth_time=p.birth_time,
        birth_place=p.birth_place,
        gender=p.gender,
        pronoun_pair=p.pronoun_pair,
        relationship_status=p.relationship_status,
        occupation=p.occupation,
        focus_areas=p.focus_areas or [],
        avoid_topics=p.avoid_topics or [],
        tone_pref=p.tone_pref,
        depth_pref=p.depth_pref,
        belief_stance=p.belief_stance,
        notes=p.notes,
    )


@router.put("/profile", response_model=ProfileOut)
async def update_profile(payload: ProfileIn, user: ActiveUser, session: DbSession) -> ProfileOut:
    p = await session.get(Profile, user.id)
    if p is None:
        p = Profile(user_id=user.id)
        session.add(p)

    for field, gt in payload.model_dump().items():
        setattr(p, field, gt)

    session.add(p)
    await session.commit()
    return ProfileOut(**payload.model_dump())


class QuotaOut(BaseModel):
    used: int
    limit: int
    remaining: int
    exhausted: bool
    # Thời điểm hạn mức làm mới (ISO, UTC) + số giây còn lại.
    reset_at: datetime
    seconds_until_reset: int


@router.get("/quota", response_model=QuotaOut)
async def get_quota(user: ActiveUser, session: DbSession) -> QuotaOut:
    """Số lượt bốc còn lại hôm nay. Reset lúc 00:00 giờ Việt Nam."""
    quota_status = await quota.get_quota_status(session, user)
    return QuotaOut(
        used=quota_status.used,
        limit=quota_status.limit,
        remaining=quota_status.remaining,
        exhausted=quota_status.exhausted,
        reset_at=quota_status.reset_at,
        seconds_until_reset=quota_status.seconds_until_reset,
    )


class MemoryOut(BaseModel):
    readings_count: int
    rolling_summary: str | None
    recurring_themes: dict[str, Any]
    open_threads: list[str]
    # Chỉ 12 lá hay ra nhất — trả cả 78 lá thì vô nghĩa với người xem.
    top_cards: list[dict[str, Any]]


@router.get("/memory", response_model=MemoryOut)
async def get_memory(user: ActiveUser, session: DbSession) -> MemoryOut:
    m = await session.get(UserMemory, user.id)
    if m is None:
        return MemoryOut(
            readings_count=0,
            rolling_summary=None,
            recurring_themes={},
            open_threads=[],
            top_cards=[],
        )
    ranked = sorted(
        (m.card_stats or {}).items(), key=lambda kv: -int((kv[1] or {}).get("count", 0))
    )[:12]
    return MemoryOut(
        readings_count=m.readings_count or 0,
        rolling_summary=m.rolling_summary,
        recurring_themes=m.recurring_themes or {},
        open_threads=m.open_threads or [],
        top_cards=[
            {
                "card_id": k,
                "name": (v or {}).get("name", k),
                "count": (v or {}).get("count", 0),
                "upright": (v or {}).get("upright", 0),
                "reversed": (v or {}).get("reversed", 0),
            }
            for k, v in ranked
        ],
    )


@router.delete("/memory", status_code=204)
async def delete_memory(user: ActiveUser, session: DbSession) -> None:
    """Xoá sạch ký ức. Lịch sử các lượt vẫn còn — chỉ xoá phần đã chắt lọc."""
    m = await session.get(UserMemory, user.id)
    if m is not None:
        m.rolling_summary = None
        m.card_stats = {}
        m.recurring_themes = {}
        m.open_threads = []
        m.readings_count = 0
        m.summarized_through_id = None
        m.summarized_at = None
        session.add(m)
        await session.commit()


# Được import bởi app.main để đăng ký router.
__all__ = ["router", "mem"]
