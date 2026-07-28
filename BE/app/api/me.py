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

router = APIRouter(prefix="/me", tags=["ho-so"])

_KHOA_XUNG_HO = [k for k, _, _ in PRONOUN_PAIRS]


class HoSoIn(BaseModel):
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
    tone_pref: str = Field(default="am-ap", pattern="^(am-ap|thang-than|huyen-bi)$")
    depth_pref: str = Field(default="vua", pattern="^(ngan|vua|sau)$")
    belief_stance: str = Field(
        default="tham-khao", pattern="^(tham-khao|tin|hoai-nghi)$"
    )
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("pronoun_pair")
    @classmethod
    def xung_ho_hop_le(cls, v: str | None) -> str | None:
        if v is not None and v not in _KHOA_XUNG_HO:
            raise ValueError(f"Cặp xưng hô không hợp lệ. Chọn một trong: {_KHOA_XUNG_HO}")
        return v

    @field_validator("focus_areas")
    @classmethod
    def chu_de_hop_le(cls, v: list[str]) -> list[str]:
        sai = [x for x in v if x not in FOCUS_AREAS]
        if sai:
            raise ValueError(f"Chủ đề không hợp lệ: {sai}")
        return v[:7]

    @field_validator("avoid_topics")
    @classmethod
    def gioi_han_tranh(cls, v: list[str]) -> list[str]:
        return [x[:60] for x in v[:10]]


class HoSoOut(HoSoIn):
    pass


class TuyChonOut(BaseModel):
    """Danh sách lựa chọn cho form — để frontend khỏi hard-code."""

    pronoun_pairs: list[dict[str, str]]
    focus_areas: list[str]


@router.get("/profile/options", response_model=TuyChonOut)
async def tuy_chon() -> TuyChonOut:
    return TuyChonOut(
        pronoun_pairs=[
            {"key": k, "nhan": f"{nguoi_hoi} – {nguoi_doc}"}
            for k, nguoi_hoi, nguoi_doc in PRONOUN_PAIRS
        ],
        focus_areas=FOCUS_AREAS,
    )


@router.get("/profile", response_model=HoSoOut)
async def xem_ho_so(user: ActiveUser, session: DbSession) -> HoSoOut:
    p = await session.get(Profile, user.id)
    if p is None:
        return HoSoOut(display_name=user.display_name)
    return HoSoOut(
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


@router.put("/profile", response_model=HoSoOut)
async def sua_ho_so(payload: HoSoIn, user: ActiveUser, session: DbSession) -> HoSoOut:
    p = await session.get(Profile, user.id)
    if p is None:
        p = Profile(user_id=user.id)
        session.add(p)

    for truong, gt in payload.model_dump().items():
        setattr(p, truong, gt)

    session.add(p)
    await session.commit()
    return HoSoOut(**payload.model_dump())


class HanMucOut(BaseModel):
    da_dung: int
    gioi_han: int
    con_lai: int
    het_han_muc: bool
    # Thời điểm hạn mức làm mới (ISO, UTC) + số giây còn lại.
    reset_luc: datetime
    giay_toi_khi_reset: int


@router.get("/quota", response_model=HanMucOut)
async def han_muc(user: ActiveUser, session: DbSession) -> HanMucOut:
    """Số lượt bốc còn lại hôm nay. Reset lúc 00:00 giờ Việt Nam."""
    hm = await quota.lay_han_muc(session, user)
    return HanMucOut(
        da_dung=hm.da_dung,
        gioi_han=hm.gioi_han,
        con_lai=hm.con_lai,
        het_han_muc=hm.het_han_muc,
        reset_luc=hm.reset_luc,
        giay_toi_khi_reset=hm.giay_toi_khi_reset,
    )


class KyUcOut(BaseModel):
    readings_count: int
    rolling_summary: str | None
    recurring_themes: dict[str, Any]
    open_threads: list[str]
    # Chỉ 12 lá hay ra nhất — trả cả 78 lá thì vô nghĩa với người xem.
    la_hay_ra: list[dict[str, Any]]


@router.get("/memory", response_model=KyUcOut)
async def xem_ky_uc(user: ActiveUser, session: DbSession) -> KyUcOut:
    m = await session.get(UserMemory, user.id)
    if m is None:
        return KyUcOut(
            readings_count=0,
            rolling_summary=None,
            recurring_themes={},
            open_threads=[],
            la_hay_ra=[],
        )
    xep = sorted(
        (m.card_stats or {}).items(), key=lambda kv: -int((kv[1] or {}).get("n", 0))
    )[:12]
    return KyUcOut(
        readings_count=m.readings_count or 0,
        rolling_summary=m.rolling_summary,
        recurring_themes=m.recurring_themes or {},
        open_threads=m.open_threads or [],
        la_hay_ra=[
            {
                "card_id": k,
                "name": (v or {}).get("name", k),
                "n": (v or {}).get("n", 0),
                "upright": (v or {}).get("upright", 0),
                "reversed": (v or {}).get("reversed", 0),
            }
            for k, v in xep
        ],
    )


@router.delete("/memory", status_code=204)
async def xoa_ky_uc(user: ActiveUser, session: DbSession) -> None:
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
