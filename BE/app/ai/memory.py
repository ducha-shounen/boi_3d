"""Hồ sơ + ký ức dài hạn: dựng ảnh chụp ngữ cảnh và cập nhật sau mỗi lượt.

Nguyên tắc chi phí: gần như mọi thứ ở đây tính bằng Python thuần, miễn phí.
Chỉ `rolling_summary` cần một lời gọi LLM rẻ, và nó KHÔNG chạy sau mỗi lượt —
xem `can_tom_tat_lai()`.

Nguyên tắc cache: ảnh chụp được lấy MỘT LẦN lúc tạo lượt và lưu vào
`readings.context_snapshot`. Mọi lời gọi trong lượt đều render từ ảnh chụp đó,
nên người dùng sửa hồ sơ giữa chừng không phá prefix cache và không làm đổi
giọng giữa cuộc trò chuyện.
"""

import logging
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.memory import UserMemory
from app.models.profile import PRONOUN_PAIRS, Profile
from app.models.reading import Reading
from app.models.user import User

log = logging.getLogger("astra.memory")

# Trần cứng để khối S2 không phình ra nuốt mất ngân sách token.
DAI_TOM_TAT_TOI_DA = 1200
SO_LA_HAY_RA = 5
SO_CHUYEN_DANG_DO = 3

# Ngưỡng kích hoạt tóm tắt lại.
SO_LUOT_MOI_TRUOC_KHI_TOM_TAT = 3
HAN_TOM_TAT = timedelta(days=7)

_NHAN_CHU_DE = {
    "tinh-cam": "tình cảm",
    "su-nghiep": "sự nghiệp / học hành",
    "tai-chinh": "tiền bạc",
    "suc-khoe": "sức khoẻ",
    "gia-dinh": "gia đình",
    "quyet-dinh": "quyết định khó",
    "nguoi-khac": "về người khác",
    "ban-than": "bản thân",
    "mo-ho": "chưa rõ chủ đề",
}

_NHAN_GIONG = {
    "am-ap": "ấm áp, nhiều đồng cảm",
    "thang-than": "thẳng thắn, ít vòng vo",
    "huyen-bi": "đậm chất nghi lễ, nhiều hình ảnh",
}
_NHAN_DO_SAU = {"ngan": "ngắn gọn", "vua": "vừa phải", "sau": "đào sâu"}
_NHAN_LAP_TRUONG = {
    "tham-khao": "xem như một cách phản tư",
    "tin": "tin vào tarot",
    "hoai-nghi": "khá hoài nghi — hãy đóng khung rõ đây là công cụ phản tư",
}


async def lay_hoac_tao_memory(session: AsyncSession, user_id) -> UserMemory:
    m = await session.get(UserMemory, user_id)
    if m is None:
        m = UserMemory(user_id=user_id)
        session.add(m)
        await session.flush()
    return m


def _dong_ho_so(p: Profile | None, user: User) -> tuple[list[str], dict[str, str] | None]:
    """Dựng các dòng mô tả hồ sơ, THỨ TỰ CỐ ĐỊNH (quan trọng cho prefix cache)."""
    if p is None:
        return [], None

    dong: list[str] = []
    ten = p.display_name or user.display_name
    if ten:
        dong.append(f"Tên gọi: {ten}")
    if p.birth_date:
        tuoi = (datetime.now(UTC).date() - p.birth_date).days // 365
        dong.append(f"Sinh ngày {p.birth_date.isoformat()} (khoảng {tuoi} tuổi)")
    if p.birth_time:
        dong.append(f"Giờ sinh: {p.birth_time}")
    if p.birth_place:
        dong.append(f"Nơi sinh: {p.birth_place}")
    if p.gender:
        dong.append(f"Giới tính: {p.gender}")
    if p.relationship_status:
        dong.append(f"Tình trạng mối quan hệ: {p.relationship_status}")
    if p.occupation:
        dong.append(f"Công việc: {p.occupation}")
    if p.focus_areas:
        ten_cd = [_NHAN_CHU_DE.get(x, x) for x in p.focus_areas]
        dong.append(f"Quan tâm nhiều tới: {', '.join(ten_cd)}")
    if p.tone_pref in _NHAN_GIONG:
        dong.append(f"Muốn giọng đọc: {_NHAN_GIONG[p.tone_pref]}")
    if p.depth_pref in _NHAN_DO_SAU:
        dong.append(f"Độ dài mong muốn: {_NHAN_DO_SAU[p.depth_pref]}")
    if p.belief_stance in _NHAN_LAP_TRUONG:
        dong.append(f"Lập trường: {_NHAN_LAP_TRUONG[p.belief_stance]}")
    if p.notes:
        dong.append(f"Người này muốn bạn biết: {p.notes[:500]}")

    xung_ho = None
    if p.pronoun_pair:
        for khoa, nguoi_hoi, nguoi_doc in PRONOUN_PAIRS:
            if khoa == p.pronoun_pair:
                xung_ho = {"nguoi_hoi": nguoi_hoi, "nguoi_doc": nguoi_doc}
                break

    return dong, xung_ho


async def dung_snapshot(
    session: AsyncSession, user: User
) -> dict[str, Any]:
    """Chụp hồ sơ + ký ức thành dữ liệu render khối S2."""
    p = await session.get(Profile, user.id)
    m = await session.get(UserMemory, user.id)

    ho_so, xung_ho = _dong_ho_so(p, user)

    tom_tat = None
    chu_de_lap = None
    la_hay_ra = None
    chuyen_dang_do: list[str] = []

    if m is not None:
        if m.rolling_summary:
            tom_tat = m.rolling_summary[:DAI_TOM_TAT_TOI_DA]

        if m.recurring_themes:
            xep = sorted(
                m.recurring_themes.items(), key=lambda kv: -int(kv[1] or 0)
            )[:3]
            if xep:
                chu_de_lap = ", ".join(
                    f"{_NHAN_CHU_DE.get(k, k)} ({v} lần)" for k, v in xep
                )

        if m.card_stats:
            xep = sorted(
                m.card_stats.items(), key=lambda kv: -int((kv[1] or {}).get("n", 0))
            )[:SO_LA_HAY_RA]
            # Chỉ nhắc lá đã ra từ 2 lần trở lên, không thì chẳng có ý nghĩa gì.
            xep = [(k, v) for k, v in xep if int((v or {}).get("n", 0)) >= 2]
            if xep:
                la_hay_ra = ", ".join(
                    f"{(v or {}).get('name', k)} ({(v or {}).get('n')} lần)"
                    for k, v in xep
                )

        chuyen_dang_do = list(m.open_threads or [])[:SO_CHUYEN_DANG_DO]

    tranh = None
    if p is not None and p.avoid_topics:
        tranh = ", ".join(p.avoid_topics)

    return {
        "ho_so": ho_so,
        "xung_ho": xung_ho,
        "tom_tat": tom_tat,
        "chu_de_lap": chu_de_lap,
        "la_hay_ra": la_hay_ra,
        "chuyen_dang_do": chuyen_dang_do,
        "tranh_chu_de": tranh,
    }


async def ghi_nhan_luot(
    session: AsyncSession, user_id, reading: Reading, ten_la: dict[str, str]
) -> None:
    """Cập nhật thống kê sau khi bốc — Python thuần, không tốn token."""
    m = await lay_hoac_tao_memory(session, user_id)

    stats = dict(m.card_stats or {})
    now = datetime.now(UTC).isoformat()
    for c in reading.cards:
        cid = c["card_id"]
        o = stats.get(cid) or {"n": 0, "upright": 0, "reversed": 0}
        o["n"] = int(o.get("n", 0)) + 1
        o[c["orientation"]] = int(o.get(c["orientation"], 0)) + 1
        o["last_seen"] = now
        o["name"] = ten_la.get(cid, cid)
        stats[cid] = o
    m.card_stats = stats

    if reading.intent:
        themes = dict(m.recurring_themes or {})
        themes[reading.intent] = int(themes.get(reading.intent, 0)) + 1
        m.recurring_themes = themes

    m.readings_count = int(m.readings_count or 0) + 1
    m.updated_at = datetime.now(UTC)
    session.add(m)


def can_tom_tat_lai(m: UserMemory, so_luot_chua_gop: int) -> bool:
    """Tóm tắt lại là lời gọi LLM duy nhất ngoài luồng chính — gọi thưa thôi."""
    if so_luot_chua_gop >= SO_LUOT_MOI_TRUOC_KHI_TOM_TAT:
        return True
    if (
        m.rolling_summary
        and m.summarized_at
        and datetime.now(UTC) - m.summarized_at > HAN_TOM_TAT
        and so_luot_chua_gop > 0
    ):
        return True
    return False


async def cap_nhat_tom_tat(session: AsyncSession, user_id) -> bool:
    """Gộp các lượt chưa tóm tắt vào rolling_summary. Trả True nếu có chạy.

    Idempotent nhờ `summarized_through_id`: nếu FastAPI Cloud giết background
    task giữa chừng thì lần sau chạy bù, không hỏng gì.
    """
    from app.ai.deepseek import LoiDeepSeek, chat_khong_stream
    from app.models.message import PHASE_LUAN_GIAI, Message
    from app.prompts import registry
    from app.settings import settings
    from app.tarot.deck import lay_deck

    m = await lay_hoac_tao_memory(session, user_id)

    q = select(Reading).where(Reading.user_id == user_id).order_by(Reading.created_at)
    if m.summarized_through_id is not None:
        moc = await session.get(Reading, m.summarized_through_id)
        if moc is not None:
            q = q.where(Reading.created_at > moc.created_at)
    chua_gop = list((await session.execute(q)).scalars().all())

    if not can_tom_tat_lai(m, len(chua_gop)):
        return False

    deck = lay_deck()
    cac_luot = []
    for r in chua_gop:
        tin = (
            await session.execute(
                select(Message)
                .where(
                    Message.reading_id == r.id,
                    Message.phase == PHASE_LUAN_GIAI,
                    Message.role == "assistant",
                )
                .limit(1)
            )
        ).scalars().first()
        ten = ", ".join(
            (deck.lay(c["card_id"]) or {}).get("name", c["card_id"]) for c in r.cards
        )
        cac_luot.append(
            {
                "ngay": r.created_at.date().isoformat(),
                "cau_hoi": r.question[:160],
                "ten_la": ten,
                "trich": (tin.content[:220] if tin else "(chưa luận giải)"),
            }
        )

    prompt = registry.render_nhiem_vu(
        settings.PROMPT_VERSION,
        "30_memory_update.md.j2",
        tom_tat_cu=m.rolling_summary or "",
        cac_luot=cac_luot,
    )

    try:
        kq = await chat_khong_stream(
            [{"role": "user", "content": prompt}],
            model=settings.DEEPSEEK_MODEL,
            max_tokens=600,
            temperature=0.3,
            thinking=False,
        )
    except LoiDeepSeek:
        log.warning("Không tóm tắt được ký ức, để lần sau chạy bù.")
        return False

    m.rolling_summary = (kq.van_ban or "").strip()[:DAI_TOM_TAT_TOI_DA]
    m.summarized_through_id = chua_gop[-1].id
    m.summarized_at = datetime.now(UTC)
    m.updated_at = datetime.now(UTC)
    session.add(m)
    await session.commit()
    log.info("Đã cập nhật ký ức cho user %s (%d lượt)", user_id, len(chua_gop))
    return True
