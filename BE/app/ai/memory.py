"""Hồ sơ + ký ức dài hạn: dựng ảnh chụp ngữ cảnh và cập nhật sau mỗi lượt.

Nguyên tắc chi phí: gần như mọi thứ ở đây tính bằng Python thuần, miễn phí.
Chỉ `rolling_summary` cần một lời gọi LLM rẻ, và nó KHÔNG chạy sau mỗi lượt —
xem `should_resummarize()`.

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
MAX_SUMMARY_LENGTH = 1200
MAX_FREQUENT_CARDS = 5
MAX_OPEN_THREADS = 3

RESUMMARIZE_AFTER_READINGS = 3
SUMMARY_STALE_AFTER = timedelta(days=7)

_THEME_LABELS = {
    "relationship": "tình cảm",
    "career": "sự nghiệp / học hành",
    "finance": "tiền bạc",
    "health": "sức khoẻ",
    "family": "gia đình",
    "decision": "quyết định khó",
    "third-party": "về người khác",
    "self": "bản thân",
    "unclear": "chưa rõ chủ đề",
}

_TONE_LABELS = {
    "warm": "ấm áp, nhiều đồng cảm",
    "direct": "thẳng thắn, ít vòng vo",
    "mystical": "đậm chất nghi lễ, nhiều hình ảnh",
}
_DEPTH_LABELS = {"short": "ngắn gọn", "medium": "vừa phải", "deep": "đào sâu"}
_BELIEF_STANCE_LABELS = {
    "reflective": "xem như một cách phản tư",
    "believer": "tin vào tarot",
    "skeptic": "khá hoài nghi — hãy đóng khung rõ đây là công cụ phản tư",
}


async def get_or_create_memory(session: AsyncSession, user_id) -> UserMemory:
    m = await session.get(UserMemory, user_id)
    if m is None:
        m = UserMemory(user_id=user_id)
        session.add(m)
        await session.flush()
    return m


def _build_profile_lines(p: Profile | None, user: User) -> tuple[list[str], dict[str, str] | None]:
    """Dựng các dòng mô tả hồ sơ, THỨ TỰ CỐ ĐỊNH (quan trọng cho prefix cache)."""
    if p is None:
        return [], None

    lines: list[str] = []
    name = p.display_name or user.display_name
    if name:
        lines.append(f"Tên gọi: {name}")
    if p.birth_date:
        age = (datetime.now(UTC).date() - p.birth_date).days // 365
        lines.append(f"Sinh ngày {p.birth_date.isoformat()} (khoảng {age} tuổi)")
    if p.birth_time:
        lines.append(f"Giờ sinh: {p.birth_time}")
    if p.birth_place:
        lines.append(f"Nơi sinh: {p.birth_place}")
    if p.gender:
        lines.append(f"Giới tính: {p.gender}")
    if p.relationship_status:
        lines.append(f"Tình trạng mối quan hệ: {p.relationship_status}")
    if p.occupation:
        lines.append(f"Công việc: {p.occupation}")
    if p.focus_areas:
        theme_labels = [_THEME_LABELS.get(x, x) for x in p.focus_areas]
        lines.append(f"Quan tâm nhiều tới: {', '.join(theme_labels)}")
    if p.tone_pref in _TONE_LABELS:
        lines.append(f"Muốn giọng đọc: {_TONE_LABELS[p.tone_pref]}")
    if p.depth_pref in _DEPTH_LABELS:
        lines.append(f"Độ dài mong muốn: {_DEPTH_LABELS[p.depth_pref]}")
    if p.belief_stance in _BELIEF_STANCE_LABELS:
        lines.append(f"Lập trường: {_BELIEF_STANCE_LABELS[p.belief_stance]}")
    if p.notes:
        lines.append(f"Người này muốn bạn biết: {p.notes[:500]}")

    pronoun_form = None
    if p.pronoun_pair:
        for key, asker, reader in PRONOUN_PAIRS:
            if key == p.pronoun_pair:
                pronoun_form = {"asker": asker, "reader": reader}
                break

    return lines, pronoun_form


async def build_snapshot(
    session: AsyncSession, user: User
) -> dict[str, Any]:
    """Chụp hồ sơ + ký ức thành dữ liệu render khối S2."""
    p = await session.get(Profile, user.id)
    m = await session.get(UserMemory, user.id)

    profile_lines, pronoun_form = _build_profile_lines(p, user)

    summary = None
    recurring_theme_label = None
    frequent_cards_label = None
    open_threads: list[str] = []

    if m is not None:
        if m.rolling_summary:
            summary = m.rolling_summary[:MAX_SUMMARY_LENGTH]

        if m.recurring_themes:
            ranked = sorted(
                m.recurring_themes.items(), key=lambda kv: -int(kv[1] or 0)
            )[:3]
            if ranked:
                recurring_theme_label = ", ".join(
                    f"{_THEME_LABELS.get(k, k)} ({v} lần)" for k, v in ranked
                )

        if m.card_stats:
            ranked = sorted(
                m.card_stats.items(), key=lambda kv: -int((kv[1] or {}).get("count", 0))
            )[:MAX_FREQUENT_CARDS]
            # Chỉ nhắc lá đã ra từ 2 lần trở lên, không thì chẳng có ý nghĩa gì.
            ranked = [(k, v) for k, v in ranked if int((v or {}).get("count", 0)) >= 2]
            if ranked:
                frequent_cards_label = ", ".join(
                    f"{(v or {}).get('name', k)} ({(v or {}).get('count')} lần)"
                    for k, v in ranked
                )

        open_threads = list(m.open_threads or [])[:MAX_OPEN_THREADS]

    avoid_topics_label = None
    if p is not None and p.avoid_topics:
        avoid_topics_label = ", ".join(p.avoid_topics)

    return {
        "profile_lines": profile_lines,
        "pronoun_form": pronoun_form,
        "summary": summary,
        "recurring_theme_label": recurring_theme_label,
        "frequent_cards_label": frequent_cards_label,
        "open_threads": open_threads,
        "avoid_topics_label": avoid_topics_label,
    }


async def record_turn(
    session: AsyncSession, user_id, reading: Reading, card_names: dict[str, str]
) -> None:
    """Cập nhật thống kê sau khi bốc — Python thuần, không tốn token."""
    m = await get_or_create_memory(session, user_id)

    stats = dict(m.card_stats or {})
    now = datetime.now(UTC).isoformat()
    for c in reading.cards:
        cid = c["card_id"]
        o = stats.get(cid) or {"count": 0, "upright": 0, "reversed": 0}
        o["count"] = int(o.get("count", 0)) + 1
        o[c["orientation"]] = int(o.get(c["orientation"], 0)) + 1
        o["last_seen"] = now
        o["name"] = card_names.get(cid, cid)
        stats[cid] = o
    m.card_stats = stats

    if reading.intent:
        themes = dict(m.recurring_themes or {})
        themes[reading.intent] = int(themes.get(reading.intent, 0)) + 1
        m.recurring_themes = themes

    m.readings_count = int(m.readings_count or 0) + 1
    m.updated_at = datetime.now(UTC)
    session.add(m)


def should_resummarize(m: UserMemory, unmerged_reading_count: int) -> bool:
    """Tóm tắt lại là lời gọi LLM duy nhất ngoài luồng chính — gọi thưa thôi."""
    if unmerged_reading_count >= RESUMMARIZE_AFTER_READINGS:
        return True
    if (
        m.rolling_summary
        and m.summarized_at
        and datetime.now(UTC) - m.summarized_at > SUMMARY_STALE_AFTER
        and unmerged_reading_count > 0
    ):
        return True
    return False


async def update_rolling_summary(session: AsyncSession, user_id) -> bool:
    """Gộp các lượt chưa tóm tắt vào rolling_summary. Trả True nếu có chạy.

    Idempotent nhờ `summarized_through_id`: nếu FastAPI Cloud giết background
    task giữa chừng thì lần sau chạy bù, không hỏng gì.
    """
    from app.ai.deepseek import DeepSeekError, chat_non_stream
    from app.models.message import PHASE_INTERPRETATION, Message
    from app.prompts import registry
    from app.settings import settings
    from app.tarot.deck import get_deck

    m = await get_or_create_memory(session, user_id)

    q = select(Reading).where(Reading.user_id == user_id).order_by(Reading.created_at)
    if m.summarized_through_id is not None:
        last_merged = await session.get(Reading, m.summarized_through_id)
        if last_merged is not None:
            q = q.where(Reading.created_at > last_merged.created_at)
    unmerged_readings = list((await session.execute(q)).scalars().all())

    if not should_resummarize(m, len(unmerged_readings)):
        return False

    # Một truy vấn cho TẤT CẢ các lượt, thay vì mỗi lượt một lần SELECT.
    rows = (
        await session.execute(
            select(Message)
            .where(
                Message.reading_id.in_([r.id for r in unmerged_readings]),
                Message.phase == PHASE_INTERPRETATION,
                Message.role == "assistant",
            )
            .order_by(Message.seq)
        )
    ).scalars().all()
    interpretation_by_reading: dict[Any, Message] = {}
    for row in rows:
        interpretation_by_reading.setdefault(row.reading_id, row)

    deck = get_deck()
    turns = []
    for r in unmerged_readings:
        assistant_message = interpretation_by_reading.get(r.id)
        card_names_str = ", ".join(
            (deck.get(c["card_id"]) or {}).get("name", c["card_id"]) for c in r.cards
        )
        turns.append(
            {
                "date": r.created_at.date().isoformat(),
                "question": r.question[:160],
                "card_names": card_names_str,
                "excerpt": (assistant_message.content[:220] if assistant_message else "(chưa luận giải)"),
            }
        )

    prompt = registry.render_task_block(
        settings.PROMPT_VERSION,
        "30_memory_update.md.j2",
        previous_summary=m.rolling_summary or "",
        turns=turns,
    )

    try:
        result = await chat_non_stream(
            [{"role": "user", "content": prompt}],
            model=settings.DEEPSEEK_MODEL,
            max_tokens=600,
            temperature=0.3,
            thinking=False,
        )
    except DeepSeekError:
        log.warning("Không tóm tắt được ký ức, để lần sau chạy bù.")
        return False

    m.rolling_summary = (result.text or "").strip()[:MAX_SUMMARY_LENGTH]
    m.summarized_through_id = unmerged_readings[-1].id
    m.summarized_at = datetime.now(UTC)
    m.updated_at = datetime.now(UTC)
    session.add(m)
    await session.commit()
    log.info("Đã cập nhật ký ức cho user %s (%d lượt)", user_id, len(unmerged_readings))
    return True
