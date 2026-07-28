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

from app.ai.deepseek import LoiDeepSeek, stream_chat
from app.core.deps import ActiveUser, DbSession
from app.models.message import PHASE_CHAT, PHASE_KHAI_MO, PHASE_LUAN_GIAI
from app.models.reading import Reading
from app.schemas.tarot import HoiTiepIn, TinNhanOut
from app.services import reading_service as rs
from app.tarot import guardrails

log = logging.getLogger("astra.stream")

router = APIRouter(prefix="/tarot", tags=["tarot"])

# Chia nhỏ văn bản khi phát lại bản đã lưu, để vẫn có cảm giác chữ đang chảy
# thay vì đổ ụp một cục.
CO_MANH_PHAT_LAI = 24


def _su_kien(ten: str, du_lieu: dict) -> ServerSentEvent:
    # `data` được FastAPI tự JSON-hoá — không tự json.dumps, nếu không sẽ bị
    # mã hoá hai lần thành chuỗi JSON lồng chuỗi.
    return ServerSentEvent(event=ten, data=du_lieu)


async def _lay_reading(session, reading_id: uuid.UUID, user) -> Reading:
    reading = await session.get(Reading, reading_id)
    if reading is None or reading.user_id != user.id:
        raise HTTPException(status_code=404, detail="Không tìm thấy lượt xem bài.")
    return reading


async def _phat_lai(tin, phase: str) -> AsyncIterator[ServerSentEvent]:
    """Phát lại lượt lời đã lưu — không tốn một đồng token nào."""
    yield _su_kien("meta", {"phase": phase, "model": tin.model, "replay": True})
    van_ban = tin.content
    for i in range(0, len(van_ban), CO_MANH_PHAT_LAI):
        yield _su_kien("chunk", {"delta": van_ban[i : i + CO_MANH_PHAT_LAI]})
        await asyncio.sleep(0)  # nhường vòng lặp sự kiện
    yield _su_kien(
        "done",
        {
            "message_id": str(tin.id),
            "usage": tin.usage,
            "finish_reason": tin.finish_reason,
            "replay": True,
        },
    )


async def _sinh(
    session, reading: Reading, phase: str, cau_hoi_tiep: str | None = None
) -> AsyncIterator[ServerSentEvent]:
    """Gọi model và chảy chữ về client, đồng thời tích luỹ để lưu lại."""
    messages, nhiem_vu, ts = await rs.chuan_bi(session, reading, phase, cau_hoi_tiep)

    yield _su_kien("meta", {"phase": phase, "model": ts["model"], "replay": False})

    tich_luy: list[str] = []
    usage: dict = {}
    finish_reason: str | None = None
    t0 = time.monotonic()

    async def _luu(ly_do: str | None):
        """Ghi phần đã sinh xuống DB. Trả về bản ghi, hoặc None nếu rỗng."""
        van_ban = "".join(tich_luy)
        if not van_ban:
            return None
        try:
            return await rs.ghi_lai(
                session,
                reading,
                phase=phase,
                noi_dung_nhiem_vu=nhiem_vu,
                tra_loi=van_ban,
                model=ts["model"],
                finish_reason=ly_do,
                usage=usage,
                latency_ms=int((time.monotonic() - t0) * 1000),
                hien_thi_nhiem_vu=phase == PHASE_CHAT,
                van_ban_hien_thi=cau_hoi_tiep if phase == PHASE_CHAT else None,
            )
        except Exception:
            log.exception("Không lưu được lượt lời (pha %s)", phase)
            return None

    try:
        async for loai, manh in stream_chat(
            messages,
            model=ts["model"],
            max_tokens=ts["max_tokens"],
            temperature=ts["temperature"],
            thinking=ts["thinking"],
        ):
            if loai == "chunk":
                tich_luy.append(manh)
                yield _su_kien("chunk", {"delta": manh})
            elif loai == "thinking":
                yield _su_kien("thinking", {"delta": manh})
            elif loai == "finish":
                finish_reason = manh
            elif loai == "usage":
                try:
                    usage = json.loads(manh)
                except json.JSONDecodeError:
                    usage = {}
    except asyncio.CancelledError:
        # Client đóng tab giữa chừng. Vẫn lưu phần đã sinh để lần sau phát lại
        # được, thay vì phải trả tiền sinh lại từ đầu.
        await _luu("client_disconnect")
        raise
    except LoiDeepSeek as exc:
        log.warning("DeepSeek lỗi ở pha %s: %s", phase, exc)
        await _luu("error")
        yield _su_kien("error", {"code": "deepseek", "message": exc.thong_diep})
        return

    tin = await _luu(finish_reason)

    # Hậu kiểm: KHÔNG sửa ngược thứ đã chảy tới người dùng, chỉ bổ sung lưu ý.
    if guardrails.hau_kiem("".join(tich_luy)):
        yield _su_kien("caveat", {"text": guardrails.CAVEAT_MAC_DINH})

    yield _su_kien(
        "done",
        {
            "message_id": str(tin.id) if tin else None,
            "usage": usage,
            "finish_reason": finish_reason,
            "replay": False,
        },
    )


async def _luong(session, reading: Reading, phase: str, cau_hoi: str | None = None):
    if phase in (PHASE_KHAI_MO, PHASE_LUAN_GIAI):
        da_co = await rs.tim_tra_loi_da_co(session, reading.id, phase)
        if da_co is not None:
            async for sk in _phat_lai(da_co, phase):
                yield sk
            return
    async for sk in _sinh(session, reading, phase, cau_hoi):
        yield sk


async def _chan_tu_hai(session, reading: Reading, cau_hoi: str) -> bool:
    """Gắn cờ và cho biết có phải chặn cứng không (nhóm nguy cơ tự hại)."""
    chan, co, _ = guardrails.kiem_tra(cau_hoi)
    if co:
        cu = dict(reading.flags or {})
        cu["sensitive"] = sorted(set(cu.get("sensitive", [])) | set(co))
        reading.flags = cu
        session.add(reading)
        await session.commit()
    return chan


async def _luong_an_toan() -> AsyncIterator[ServerSentEvent]:
    yield _su_kien("meta", {"phase": PHASE_CHAT, "model": None, "replay": False})
    yield _su_kien("chunk", {"delta": guardrails.THONG_DIEP_AN_TOAN})
    yield _su_kien("done", {"message_id": None, "usage": {}, "finish_reason": "guard"})


# LƯU Ý VỀ API: với fastapi.sse, hàm xử lý route phải LÀ async generator và
# khai báo response_class=EventSourceResponse. Không phải `return
# EventSourceResponse(gen)` như sse-starlette — làm vậy sẽ lỗi encode.
@router.get(
    "/readings/{reading_id}/stream/khai-mo",
    response_class=EventSourceResponse,
)
async def stream_khai_mo(
    reading_id: uuid.UUID, user: ActiveUser, session: DbSession
) -> AsyncIterator[ServerSentEvent]:
    reading = await _lay_reading(session, reading_id, user)
    async for sk in _luong(session, reading, PHASE_KHAI_MO):
        yield sk


@router.get(
    "/readings/{reading_id}/stream/luan-giai",
    response_class=EventSourceResponse,
)
async def stream_luan_giai(
    reading_id: uuid.UUID, user: ActiveUser, session: DbSession
) -> AsyncIterator[ServerSentEvent]:
    reading = await _lay_reading(session, reading_id, user)
    # Chưa khai mở thì chưa luận giải — giữ đúng mạch hội thoại.
    if await rs.tim_tra_loi_da_co(session, reading.id, PHASE_KHAI_MO) is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cần khai mở trước khi luận giải.",
        )
    async for sk in _luong(session, reading, PHASE_LUAN_GIAI):
        yield sk


@router.post(
    "/readings/{reading_id}/messages",
    response_class=EventSourceResponse,
)
async def hoi_tiep(
    reading_id: uuid.UUID,
    payload: HoiTiepIn,
    user: ActiveUser,
    session: DbSession,
) -> AsyncIterator[ServerSentEvent]:
    reading = await _lay_reading(session, reading_id, user)

    if await _chan_tu_hai(session, reading, payload.content):
        # Nhóm tự hại: KHÔNG gọi model, trả thẳng thông điệp an toàn.
        async for sk in _luong_an_toan():
            yield sk
        return

    async for sk in _luong(session, reading, PHASE_CHAT, payload.content):
        yield sk


@router.post("/readings/{reading_id}/messages/sync")
async def hoi_tiep_khong_stream(
    reading_id: uuid.UUID, payload: HoiTiepIn, user: ActiveUser, session: DbSession
) -> dict:
    """Đường dự phòng khi client không dùng được SSE."""
    reading = await _lay_reading(session, reading_id, user)
    if await _chan_tu_hai(session, reading, payload.content):
        return {"content": guardrails.THONG_DIEP_AN_TOAN, "guard": True}
    tin = await rs.sinh_khong_stream(session, reading, PHASE_CHAT, payload.content)
    return {"content": tin.content, "guard": False, "message_id": str(tin.id)}


@router.post("/readings/{reading_id}/khai-mo", response_model=TinNhanOut)
async def khai_mo_khong_stream(
    reading_id: uuid.UUID, user: ActiveUser, session: DbSession
) -> TinNhanOut:
    reading = await _lay_reading(session, reading_id, user)
    return TinNhanOut.tu_model(
        await rs.sinh_khong_stream(session, reading, PHASE_KHAI_MO)
    )


@router.post("/readings/{reading_id}/luan-giai", response_model=TinNhanOut)
async def luan_giai_khong_stream(
    reading_id: uuid.UUID, user: ActiveUser, session: DbSession
) -> TinNhanOut:
    reading = await _lay_reading(session, reading_id, user)
    return TinNhanOut.tu_model(
        await rs.sinh_khong_stream(session, reading, PHASE_LUAN_GIAI)
    )
