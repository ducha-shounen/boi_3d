"""Hồ sơ + ký ức dài hạn: dựng ảnh chụp ngữ cảnh và cập nhật sau mỗi lượt.

Nguyên tắc chi phí: gần như mọi thứ ở đây tính bằng Python thuần, miễn phí.
Chỉ `rolling_summary` cần một lời gọi LLM rẻ (~1k token), chạy nền sau mỗi bài
luận giải và mỗi câu hỏi tiếp.

Nguyên tắc cache: ảnh chụp được lấy MỘT LẦN lúc tạo lượt và lưu vào
`readings.context_snapshot`. Mọi lời gọi trong lượt đều render từ ảnh chụp đó,
nên người dùng sửa hồ sơ giữa chừng không phá prefix cache và không làm đổi
giọng giữa cuộc trò chuyện.
"""

import asyncio
import logging
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import and_, or_, select, update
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

# Người chưa từng được tóm tắt có thể có cả trăm lượt cũ; phần gần nhất là đủ.
MAX_MESSAGES_PER_SUMMARY = 40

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
    name = user.display_name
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


async def update_rolling_summary(session: AsyncSession, user_id) -> bool:
    """Gộp những gì mới phát sinh vào rolling_summary. Trả True nếu có ghi.

    `summarized_at` là mốc: chỉ đọc lượt lời sinh ra sau nó. Task nền bị giết
    giữa chừng thì mốc chưa dời, lần kích hoạt sau tự gộp bù.
    """
    from app.ai.deepseek import DeepSeekError, chat_non_stream
    from app.prompts import registry
    from app.settings import settings

    # Hai lần: lượt chat dồn dập có thể chạy hai task cùng lúc, task về sau thấy
    # mốc đã dời thì phải đọc lại bản tóm tắt mới rồi gộp phần của mình.
    for _ in range(2):
        row = (
            await session.execute(
                select(UserMemory.rolling_summary, UserMemory.summarized_at).where(
                    UserMemory.user_id == user_id
                )
            )
        ).first()
        if row is None:
            return False
        previous_summary, watermark = row

        turns, new_watermark = await _collect_new_turns(session, user_id, watermark)
        # Trả kết nối về pool trước khi chờ model.
        await session.commit()
        if not turns:
            return False

        prompt = registry.render_task_block(
            settings.PROMPT_VERSION,
            "30_memory_update.md.j2",
            previous_summary=previous_summary or "",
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

        text = _trim_to_sentence((result.text or "").strip())
        if not text:
            return False

        # Chỉ ghi khi mốc còn nguyên. Người dùng bấm xoá ký ức trong lúc chờ
        # model cũng dời mốc, nên bản tóm tắt cũ không thể sống lại.
        now = datetime.now(UTC)
        written = await session.execute(
            update(UserMemory)
            .where(
                UserMemory.user_id == user_id,
                UserMemory.summarized_at.is_not_distinct_from(watermark),
            )
            .values(rolling_summary=text, summarized_at=new_watermark, updated_at=now)
        )
        await session.commit()
        if written.rowcount:
            log.info("Đã cập nhật ký ức cho user %s (%d lượt)", user_id, len(turns))
            return True
    return False


def _trim_to_sentence(text: str) -> str:
    if len(text) <= MAX_SUMMARY_LENGTH:
        return text
    head = text[:MAX_SUMMARY_LENGTH]
    end = max(head.rfind(c) for c in ".;\n")
    return head[: end + 1].strip() if end > 0 else head


def _advice_excerpt(interpretation: str) -> str:
    """Hướng chủ đạo ở đầu bài và bước tiếp theo ở cuối; bài cũ không có mục cuối."""
    head = interpretation[:400]
    _, heading, step = interpretation[400:].partition("### Bước tiếp theo")
    return f"{head}\n{heading}{step[:400]}" if heading else head


async def _collect_new_turns(
    session: AsyncSession, user_id, watermark: datetime | None
) -> tuple[list[dict[str, Any]], datetime | None]:
    """Gom bài luận giải và lời người dùng nói trong chat, theo từng lượt bài."""
    from app.models.message import PHASE_CHAT, PHASE_INTERPRETATION, Message

    q = (
        select(Message, Reading)
        .join(Reading, Reading.id == Message.reading_id)
        .where(
            Reading.user_id == user_id,
            or_(
                and_(Message.phase == PHASE_INTERPRETATION, Message.role == "assistant"),
                and_(Message.phase == PHASE_CHAT, Message.role == "user"),
            ),
        )
        .order_by(Message.created_at.desc())
        .limit(MAX_MESSAGES_PER_SUMMARY)
    )
    if watermark is not None:
        q = q.where(Message.created_at > watermark)
    rows = list(reversed((await session.execute(q)).all()))
    if not rows:
        return [], watermark

    turns: dict[Any, dict[str, Any]] = {}
    for message, reading in rows:
        turn = turns.setdefault(
            reading.id,
            {
                "date": reading.created_at.date().isoformat(),
                "question": reading.question[:160],
                "direction": None,
                "said": [],
            },
        )
        if message.phase == PHASE_INTERPRETATION:
            turn["direction"] = _advice_excerpt(message.content)
        else:
            turn["said"].append((message.display_text or "")[:500])
    return list(turns.values()), rows[-1][0].created_at


async def summarize_in_background(user_id) -> None:
    """Dùng session riêng vì session của request có thể đã đóng."""
    from app.db import SessionLocal

    try:
        async with SessionLocal() as s:
            await update_rolling_summary(s, user_id)
    except Exception:
        log.exception("Tóm tắt ký ức ở nền thất bại — lần sau sẽ chạy bù.")


# asyncio chỉ giữ tham chiếu yếu tới task: không giữ lại thì task có thể bị dọn
# rác giữa chừng.
_running: set[asyncio.Task] = set()


def schedule_summary(user_id) -> None:
    task = asyncio.create_task(summarize_in_background(user_id))
    _running.add(task)
    task.add_done_callback(_running.discard)
