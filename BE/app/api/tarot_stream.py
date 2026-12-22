"""Ba luồng SSE: khai mở, luận giải, hỏi tiếp.

Dùng `fastapi.sse` có sẵn từ FastAPI 0.135 — không cần `sse-starlette`. Nó tự
gửi ping mỗi 15s và tự đặt `Cache-Control: no-cache` + `X-Accel-Buffering: no`.

Khai mở và luận giải là GET và IDEMPOTENT: nếu lượt lời của pha đó đã có thì
phát lại bản đã lưu, không gọi lại DeepSeek. Bắt buộc, vì StrictMode của React
mount useEffect hai lần ở dev và người dùng có thể F5.
"""

import asyncio
import json
import logging
import time
import uuid
from collections.abc import AsyncIterator

from fastapi import APIRouter, HTTPException, status
from fastapi.sse import EventSourceResponse, ServerSentEvent

from app.ai.deepseek import DeepSeekError, stream_chat
from app.core.deps import ActiveUser, DbSession
from app.models.message import PHASE_CHAT, PHASE_OPENING, PHASE_INTERPRETATION
from app.models.reading import Reading
from app.schemas.tarot import FollowupIn, MessageOut
from app.services import reading_service as rs
from app.tarot import guardrails

log = logging.getLogger("astra.stream")

router = APIRouter(prefix="/tarot", tags=["tarot"])

# Chia nhỏ văn bản khi phát lại bản đã lưu, để vẫn có cảm giác chữ đang chảy
# thay vì đổ ụp một cục.
REPLAY_CHUNK_SIZE = 24

TRUNCATED_CAVEAT = "Bài luận giải dài quá giới hạn nên bị ngắt ở đoạn cuối."


def _event(name: str, data: dict) -> ServerSentEvent:
    # `data` được FastAPI tự JSON-hoá — không tự json.dumps, nếu không sẽ bị
    # mã hoá hai lần thành chuỗi JSON lồng chuỗi.
    return ServerSentEvent(event=name, data=data)


async def _replay(message, phase: str) -> AsyncIterator[ServerSentEvent]:
    """Phát lại lượt lời đã lưu — không tốn một đồng token nào."""
    yield _event("meta", {"phase": phase, "model": message.model, "replay": True})
    text = message.content
    for i in range(0, len(text), REPLAY_CHUNK_SIZE):
        yield _event("chunk", {"delta": text[i : i + REPLAY_CHUNK_SIZE]})
        await asyncio.sleep(0)  # nhường vòng lặp sự kiện
    if message.finish_reason == "length":
        yield _event("caveat", {"text": TRUNCATED_CAVEAT})
    yield _event(
        "done",
        {
            "message_id": str(message.id),
            "usage": message.usage,
            "finish_reason": message.finish_reason,
            "replay": True,
        },
    )


async def _generate(
    session, reading: Reading, phase: str, follow_up_question: str | None = None
) -> AsyncIterator[ServerSentEvent]:
    """Gọi model và chảy chữ về client, đồng thời tích luỹ để lưu lại."""
    messages, task_block, params = await rs.prepare(session, reading, phase, follow_up_question)

    yield _event("meta", {"phase": phase, "model": params["model"], "replay": False})

    accumulated: list[str] = []
    usage: dict = {}
    finish_reason: str | None = None
    t0 = time.monotonic()

    async def _persist(reason: str | None):
        """Ghi phần đã sinh xuống DB. Trả về bản ghi, hoặc None nếu rỗng."""
        text = "".join(accumulated)
        if not text:
            return None
        try:
            return await rs.record_answer(
                session,
                reading,
                phase=phase,
                task_block_content=task_block,
                answer_text=text,
                model=params["model"],
                finish_reason=reason,
                usage=usage,
                latency_ms=int((time.monotonic() - t0) * 1000),
                show_task_block=phase == PHASE_CHAT,
                display_text=follow_up_question if phase == PHASE_CHAT else None,
            )
        except Exception:
            log.exception("Không lưu được lượt lời (pha %s)", phase)
            return None

    try:
        async for kind, chunk in stream_chat(
            messages,
            model=params["model"],
            max_tokens=params["max_tokens"],
            temperature=params["temperature"],
            thinking=params["thinking"],
        ):
            if kind == "chunk":
                accumulated.append(chunk)
                yield _event("chunk", {"delta": chunk})
            elif kind == "thinking":
                yield _event("thinking", {"delta": chunk})
            elif kind == "finish":
                finish_reason = chunk
            elif kind == "usage":
                try:
                    usage = json.loads(chunk)
                except json.JSONDecodeError:
                    usage = {}
    except asyncio.CancelledError:
        # Client đóng tab giữa chừng. Vẫn lưu phần đã sinh để lần sau phát lại
        # được, thay vì phải trả tiền sinh lại từ đầu.
        await _persist("client_disconnect")
        raise
    except DeepSeekError as exc:
        log.warning("DeepSeek lỗi ở pha %s: %s", phase, exc)
        await _persist("error")
        yield _event("error", {"code": "deepseek", "message": exc.message})
        return

    message = await _persist(finish_reason)

    # Hậu kiểm: KHÔNG sửa ngược thứ đã chảy tới người dùng, chỉ bổ sung lưu ý.
    # Client chỉ giữ một caveat nên gộp lại thành một sự kiện.
    caveats = []
    if finish_reason == "length":
        log.warning("Lượt lời pha %s bị cắt vì chạm max_tokens", phase)
        caveats.append(TRUNCATED_CAVEAT)
    if guardrails.post_check("".join(accumulated)):
        caveats.append(guardrails.DEFAULT_CAVEAT)
    if caveats:
        yield _event("caveat", {"text": " ".join(caveats)})

    yield _event(
        "done",
        {
            "message_id": str(message.id) if message else None,
            "usage": usage,
            "finish_reason": finish_reason,
            "replay": False,
        },
    )


async def _stream(session, reading: Reading, phase: str, question: str | None = None):
    if phase in (PHASE_OPENING, PHASE_INTERPRETATION):
        existing = await rs.find_existing_answer(session, reading.id, phase)
        if existing is not None:
            async for event in _replay(existing, phase):
                yield event
            return
    async for event in _generate(session, reading, phase, question):
        yield event


async def _block_self_harm(session, reading: Reading, question: str) -> bool:
    """Gắn cờ và cho biết có phải chặn cứng không (nhóm nguy cơ tự hại)."""
    blocked, flags, _ = guardrails.check(question)
    if flags:
        reading.add_flags("sensitive", flags)
        session.add(reading)
        await session.commit()
    return blocked


async def _safe_stream() -> AsyncIterator[ServerSentEvent]:
    yield _event("meta", {"phase": PHASE_CHAT, "model": None, "replay": False})
    yield _event("chunk", {"delta": guardrails.SAFETY_MESSAGE})
    yield _event("done", {"message_id": None, "usage": {}, "finish_reason": "guard"})


# LƯU Ý VỀ API: với fastapi.sse, hàm xử lý route phải LÀ async generator và
# khai báo response_class=EventSourceResponse. Không phải `return
# EventSourceResponse(gen)` như sse-starlette — làm vậy sẽ lỗi encode.
@router.get(
    "/readings/{reading_id}/stream/opening",
    response_class=EventSourceResponse,
)
async def stream_opening(
    reading_id: uuid.UUID, user: ActiveUser, session: DbSession
) -> AsyncIterator[ServerSentEvent]:
    reading = await rs.get_owned_reading(session, reading_id, user)
    async for event in _stream(session, reading, PHASE_OPENING):
        yield event


@router.get(
    "/readings/{reading_id}/stream/interpretation",
    response_class=EventSourceResponse,
)
async def stream_interpretation(
    reading_id: uuid.UUID, user: ActiveUser, session: DbSession
) -> AsyncIterator[ServerSentEvent]:
    reading = await rs.get_owned_reading(session, reading_id, user)
    # Chưa khai mở thì chưa luận giải — giữ đúng mạch hội thoại.
    if await rs.find_existing_answer(session, reading.id, PHASE_OPENING) is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cần khai mở trước khi luận giải.",
        )
    async for event in _stream(session, reading, PHASE_INTERPRETATION):
        yield event


@router.post(
    "/readings/{reading_id}/messages",
    response_class=EventSourceResponse,
)
async def ask_followup(
    reading_id: uuid.UUID,
    payload: FollowupIn,
    user: ActiveUser,
    session: DbSession,
) -> AsyncIterator[ServerSentEvent]:
    reading = await rs.get_owned_reading(session, reading_id, user)

    if await _block_self_harm(session, reading, payload.content):
        # Nhóm tự hại: KHÔNG gọi model, trả thẳng thông điệp an toàn.
        async for event in _safe_stream():
            yield event
        return

    async for event in _stream(session, reading, PHASE_CHAT, payload.content):
        yield event


@router.post("/readings/{reading_id}/messages/sync")
async def ask_followup_sync(
    reading_id: uuid.UUID, payload: FollowupIn, user: ActiveUser, session: DbSession
) -> dict:
    """Đường dự phòng khi client không dùng được SSE."""
    reading = await rs.get_owned_reading(session, reading_id, user)
    if await _block_self_harm(session, reading, payload.content):
        return {"content": guardrails.SAFETY_MESSAGE, "guard": True}
    message = await rs.generate_non_stream(session, reading, PHASE_CHAT, payload.content)
    return {"content": message.content, "guard": False, "message_id": str(message.id)}
