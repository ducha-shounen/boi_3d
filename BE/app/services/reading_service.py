"""Nghiệp vụ đọc bài: dựng ngữ cảnh, gọi model, ghi lại lượt lời.

Điểm quan trọng nhất ở đây là TÍNH IDEMPOTENT của khai mở và luận giải: nếu
lượt lời của pha đó đã tồn tại thì phát lại bản đã lưu, KHÔNG gọi lại DeepSeek.
Bắt buộc phải có, vì <StrictMode> của React mount useEffect hai lần ở chế độ
dev và vì người dùng có thể bấm F5 giữa chừng — thiếu nó là bị tính tiền đôi.
"""

import time
import uuid
from collections.abc import AsyncIterator
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import context as ctx
from app.ai import memory
from app.ai.deepseek import DeepSeekError, chat_non_stream, stream_chat
from app.models.message import (
    PHASE_CHAT,
    PHASE_OPENING,
    PHASE_INTERPRETATION,
    Message,
)
from app.models.reading import STATUS_OPENED, STATUS_READ, Reading
from app.prompts import registry
from app.settings import settings
from app.tarot import guardrails


async def get_owned_reading(
    session: AsyncSession, reading_id: uuid.UUID, user, *, allow_admin: bool = False
) -> Reading:
    """Lấy lượt xem bài, 404 nếu không có hoặc không thuộc về người gọi.

    Trả 404 (không phải 403) cho lượt của người khác là cố ý: 403 sẽ xác nhận
    rằng id đó có tồn tại.
    """
    reading = await session.get(Reading, reading_id)
    owned = reading is not None and (
        reading.user_id == user.id or (allow_admin and user.is_admin)
    )
    if not owned:
        raise HTTPException(status_code=404, detail="Không tìm thấy lượt xem bài.")
    return reading


async def get_messages(session: AsyncSession, reading_id: uuid.UUID) -> list[Message]:
    res = await session.execute(
        select(Message).where(Message.reading_id == reading_id).order_by(Message.seq)
    )
    return list(res.scalars().all())


def history_for_model(messages: list[Message]) -> list[tuple[str, str]]:
    """Chuyển bản ghi DB thành (role, content) — GỒM CẢ khối nhiệm vụ ẩn.

    Giữ nguyên cả phần visible=False mới replay đúng được ngữ cảnh model đã
    thấy, và mới giữ được tiền tố cache khớp từng byte.
    """
    return [(m.role, m.content) for m in messages]


async def find_existing_answer(
    session: AsyncSession, reading_id: uuid.UUID, phase: str
) -> Message | None:
    """Tìm câu trả lời của model cho một pha — nền tảng của tính idempotent."""
    res = await session.execute(
        select(Message)
        .where(
            Message.reading_id == reading_id,
            Message.phase == phase,
            Message.role == "assistant",
        )
        .order_by(Message.seq)
    )
    return res.scalars().first()


async def _next_seq(session: AsyncSession, reading_id: uuid.UUID) -> int:
    msgs = await get_messages(session, reading_id)
    return (msgs[-1].seq + 1) if msgs else 0


def _params_for_phase(reading: Reading, phase: str) -> dict[str, Any]:
    prompt_bundle = registry.get_prompt_bundle(reading.prompt_version)
    params = dict(prompt_bundle.params[phase])
    if phase == PHASE_INTERPRETATION:
        params["model"] = settings.DEEPSEEK_MODEL_INTERPRETATION
        # Bật suy nghĩ cho luận giải: lúc đó người dùng đang đọc phần khai mở
        # nên vài giây chờ là đẹp. Khai mở và chat thì TẮT vì phải chảy chữ ngay.
        params["thinking"] = bool(params.get("thinking")) and settings.DEEPSEEK_THINKING_INTERPRETATION
    else:
        params["model"] = settings.DEEPSEEK_MODEL
        params["thinking"] = False
    return params


async def prepare(
    session: AsyncSession,
    reading: Reading,
    phase: str,
    follow_up_question: str | None = None,
) -> tuple[list[dict[str, str]], str, dict[str, Any]]:
    """Dựng messages + khối nhiệm vụ + tham số model cho một pha."""
    _, flags, guardrail_blocks = guardrails.check(follow_up_question or reading.question)

    if flags:
        reading.add_flags("sensitive", flags)
        session.add(reading)

    msgs = await get_messages(session, reading.id)
    messages, task_block = ctx.build_messages(
        reading,
        phase=phase,
        history=history_for_model(msgs),
        guardrail_blocks=guardrail_blocks,
        follow_up_question=follow_up_question,
    )
    # Trả kết nối về pool trước lời gọi model (30-120s): không commit thì
    # transaction tự mở bởi các SELECT trên giữ kết nối suốt lúc stream, và
    # chừng 10 lượt đồng thời là cạn pool, mọi request khác phải đứng chờ.
    await session.commit()
    return messages, task_block, _params_for_phase(reading, phase)


async def record_answer(
    session: AsyncSession,
    reading: Reading,
    *,
    phase: str,
    task_block_content: str,
    answer_text: str,
    model: str,
    finish_reason: str | None,
    usage: dict[str, Any],
    latency_ms: int,
    show_task_block: bool = False,
    display_text: str | None = None,
) -> Message:
    """Lưu cặp (chỉ dẫn nhiệm vụ, câu trả lời) vào cuộc hội thoại."""
    seq = await _next_seq(session, reading.id)
    prompt_bundle = registry.get_prompt_bundle(reading.prompt_version)

    session.add(
        Message(
            reading_id=reading.id,
            seq=seq,
            role="user",
            phase=phase,
            # LUÔN lưu đúng chuỗi model đã nhận. Nếu lưu câu hỏi thô thay vì
            # template đã render thì lần gọi sau replay sẽ lệch byte và mất
            # sạch prefix cache — thứ mà cả kiến trúc này sinh ra để giữ.
            content=task_block_content,
            # Bản cho người đọc (pha chat = câu người dùng gõ).
            display_text=display_text,
            # Khối nhiệm vụ khai mở/luận giải là chỉ dẫn nội bộ → ẩn khỏi UI.
            # Riêng câu hỏi tiếp của người dùng thì phải hiện.
            visible=show_task_block,
        )
    )
    message = Message(
        reading_id=reading.id,
        seq=seq + 1,
        role="assistant",
        phase=phase,
        content=answer_text,
        visible=True,
        model=model,
        finish_reason=finish_reason,
        usage=usage,
        latency_ms=latency_ms,
    )
    session.add(message)

    # Cộng dồn token của cả lượt để trang quản trị thống kê được.
    totals = dict(reading.token_usage or {})
    for k, v in usage.items():
        if isinstance(v, int):
            totals[k] = totals.get(k, 0) + v
    reading.token_usage = totals
    reading.model = model
    reading.prompt_hash = prompt_bundle.prompt_hash

    if phase == PHASE_OPENING:
        reading.status = STATUS_OPENED
    elif phase == PHASE_INTERPRETATION:
        reading.status = STATUS_READ

    violations = guardrails.post_check(answer_text)
    if violations:
        reading.add_flags("post_check", violations)

    session.add(reading)
    await session.commit()
    await session.refresh(message)
    if phase != PHASE_OPENING:
        memory.schedule_summary(reading.user_id)
    return message


async def generate_non_stream(
    session: AsyncSession,
    reading: Reading,
    phase: str,
    follow_up_question: str | None = None,
) -> Message:
    """Đường dự phòng khi client không dùng được SSE."""
    if phase in (PHASE_OPENING, PHASE_INTERPRETATION):
        existing = await find_existing_answer(session, reading.id, phase)
        if existing is not None:
            return existing

    messages, task_block, params = await prepare(session, reading, phase, follow_up_question)
    t0 = time.monotonic()
    result = await chat_non_stream(
        messages,
        model=params["model"],
        max_tokens=params["max_tokens"],
        temperature=params["temperature"],
        thinking=params["thinking"],
    )
    return await record_answer(
        session,
        reading,
        phase=phase,
        task_block_content=task_block,
        answer_text=result.text,
        model=result.model,
        finish_reason=result.finish_reason,
        usage=result.usage,
        latency_ms=int((time.monotonic() - t0) * 1000),
        show_task_block=phase == PHASE_CHAT,
        display_text=follow_up_question if phase == PHASE_CHAT else None,
    )
