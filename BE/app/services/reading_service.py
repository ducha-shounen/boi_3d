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

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import context as ctx
from app.ai.deepseek import LoiDeepSeek, chat_khong_stream, stream_chat
from app.models.message import (
    PHASE_CHAT,
    PHASE_KHAI_MO,
    PHASE_LUAN_GIAI,
    Message,
)
from app.models.reading import STATUS_OPENED, STATUS_READ, Reading
from app.prompts import registry
from app.settings import settings
from app.tarot import guardrails


async def lay_messages(session: AsyncSession, reading_id: uuid.UUID) -> list[Message]:
    res = await session.execute(
        select(Message).where(Message.reading_id == reading_id).order_by(Message.seq)
    )
    return list(res.scalars().all())


def lich_su_cho_model(messages: list[Message]) -> list[tuple[str, str]]:
    """Chuyển bản ghi DB thành (role, content) — GỒM CẢ khối nhiệm vụ ẩn.

    Giữ nguyên cả phần visible=False mới replay đúng được ngữ cảnh model đã
    thấy, và mới giữ được tiền tố cache khớp từng byte.
    """
    return [(m.role, m.content) for m in messages]


async def tim_tra_loi_da_co(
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


async def _seq_tiep(session: AsyncSession, reading_id: uuid.UUID) -> int:
    msgs = await lay_messages(session, reading_id)
    return (msgs[-1].seq + 1) if msgs else 0


def _tham_so(reading: Reading, phase: str) -> dict[str, Any]:
    bo = registry.lay_bo_prompt(reading.prompt_version)
    ts = dict(bo.tham_so[phase])
    if phase == PHASE_LUAN_GIAI:
        ts["model"] = settings.DEEPSEEK_MODEL_LUAN_GIAI
        # Bật suy nghĩ cho luận giải: lúc đó người dùng đang đọc phần khai mở
        # nên vài giây chờ là đẹp. Khai mở và chat thì TẮT vì phải chảy chữ ngay.
        ts["thinking"] = bool(ts.get("thinking")) and settings.DEEPSEEK_THINKING_LUAN_GIAI
    else:
        ts["model"] = settings.DEEPSEEK_MODEL
        ts["thinking"] = False
    return ts


async def chuan_bi(
    session: AsyncSession,
    reading: Reading,
    phase: str,
    cau_hoi_tiep: str | None = None,
) -> tuple[list[dict[str, str]], str, dict[str, Any]]:
    """Dựng messages + khối nhiệm vụ + tham số model cho một pha."""
    _, co, khoi = guardrails.kiem_tra(cau_hoi_tiep or reading.question)

    if co:
        cu = dict(reading.flags or {})
        cu["sensitive"] = sorted(set(cu.get("sensitive", [])) | set(co))
        reading.flags = cu
        session.add(reading)

    msgs = await lay_messages(session, reading.id)
    messages, nhiem_vu = ctx.dung_messages(
        reading,
        phase=phase,
        lich_su=lich_su_cho_model(msgs),
        khoi_rao_chan=khoi,
        cau_hoi_tiep=cau_hoi_tiep,
    )
    return messages, nhiem_vu, _tham_so(reading, phase)


async def ghi_lai(
    session: AsyncSession,
    reading: Reading,
    *,
    phase: str,
    noi_dung_nhiem_vu: str,
    tra_loi: str,
    model: str,
    finish_reason: str | None,
    usage: dict[str, Any],
    latency_ms: int,
    hien_thi_nhiem_vu: bool = False,
    van_ban_hien_thi: str | None = None,
) -> Message:
    """Lưu cặp (chỉ dẫn nhiệm vụ, câu trả lời) vào cuộc hội thoại."""
    seq = await _seq_tiep(session, reading.id)
    bo = registry.lay_bo_prompt(reading.prompt_version)

    session.add(
        Message(
            reading_id=reading.id,
            seq=seq,
            role="user",
            phase=phase,
            # LUÔN lưu đúng chuỗi model đã nhận. Nếu lưu câu hỏi thô thay vì
            # template đã render thì lần gọi sau replay sẽ lệch byte và mất
            # sạch prefix cache — thứ mà cả kiến trúc này sinh ra để giữ.
            content=noi_dung_nhiem_vu,
            # Bản cho người đọc (pha chat = câu người dùng gõ).
            display_text=van_ban_hien_thi,
            # Khối nhiệm vụ khai mở/luận giải là chỉ dẫn nội bộ → ẩn khỏi UI.
            # Riêng câu hỏi tiếp của người dùng thì phải hiện.
            visible=hien_thi_nhiem_vu,
        )
    )
    tin = Message(
        reading_id=reading.id,
        seq=seq + 1,
        role="assistant",
        phase=phase,
        content=tra_loi,
        visible=True,
        model=model,
        finish_reason=finish_reason,
        usage=usage,
        latency_ms=latency_ms,
    )
    session.add(tin)

    # Cộng dồn token của cả lượt để trang quản trị thống kê được.
    tong = dict(reading.token_usage or {})
    for k, v in usage.items():
        if isinstance(v, int):
            tong[k] = tong.get(k, 0) + v
    reading.token_usage = tong
    reading.model = model
    reading.prompt_hash = bo.prompt_hash

    if phase == PHASE_KHAI_MO:
        reading.status = STATUS_OPENED
    elif phase == PHASE_LUAN_GIAI:
        reading.status = STATUS_READ

    vi_pham = guardrails.hau_kiem(tra_loi)
    if vi_pham:
        cu = dict(reading.flags or {})
        cu["post_check"] = sorted(set(cu.get("post_check", [])) | set(vi_pham))
        reading.flags = cu

    session.add(reading)
    await session.commit()
    await session.refresh(tin)
    return tin


async def sinh_khong_stream(
    session: AsyncSession,
    reading: Reading,
    phase: str,
    cau_hoi_tiep: str | None = None,
) -> Message:
    """Đường dự phòng khi client không dùng được SSE."""
    if phase in (PHASE_KHAI_MO, PHASE_LUAN_GIAI):
        da_co = await tim_tra_loi_da_co(session, reading.id, phase)
        if da_co is not None:
            return da_co

    messages, nhiem_vu, ts = await chuan_bi(session, reading, phase, cau_hoi_tiep)
    t0 = time.monotonic()
    kq = await chat_khong_stream(
        messages,
        model=ts["model"],
        max_tokens=ts["max_tokens"],
        temperature=ts["temperature"],
        thinking=ts["thinking"],
    )
    return await ghi_lai(
        session,
        reading,
        phase=phase,
        noi_dung_nhiem_vu=nhiem_vu,
        tra_loi=kq.van_ban,
        model=kq.model,
        finish_reason=kq.finish_reason,
        usage=kq.usage,
        latency_ms=int((time.monotonic() - t0) * 1000),
        hien_thi_nhiem_vu=phase == PHASE_CHAT,
        van_ban_hien_thi=cau_hoi_tiep if phase == PHASE_CHAT else None,
    )
