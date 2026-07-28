"""Luồng xem bài: bốc bài và kiểm chứng lại một lượt cũ.

`POST /tarot/draw` cố ý KHÔNG gọi LLM — nó phải trả trong vài trăm mili giây
để frontend kịp mở luồng khai mở trong lúc hiệu ứng xáo bài còn đang chạy.
"""

import logging
import uuid

from fastapi import APIRouter, BackgroundTasks, HTTPException, Response, status

from app.ai import memory
from app.core.deps import ActiveUser, DbSession
from app.db import SessionLocal
from app.services import quota
from app.models.reading import STATUS_DRAWING, Reading
from app.schemas.tarot import BocBaiIn, BocBaiOut, KiemChungOut, LaBocOut
from app.settings import settings
from app.tarot import intent as intent_mod
from app.tarot.deck import lay_deck
from app.tarot.entropy import dan_hat_giong, mo_ta_nguon, tinh_seed
from app.tarot.shuffle import ALGO_HIEN_TAI, boc_tu_hat

log = logging.getLogger("astra.tarot")

router = APIRouter(prefix="/tarot", tags=["tarot"])


async def _tom_tat_nen(user_id: uuid.UUID) -> None:
    """Cập nhật ký ức ở nền, dùng session riêng (session của request đã đóng)."""
    try:
        async with SessionLocal() as s:
            await memory.cap_nhat_tom_tat(s, user_id)
    except Exception:
        log.exception("Tóm tắt ký ức ở nền thất bại — lần sau sẽ chạy bù.")


@router.post("/draw", response_model=BocBaiOut, status_code=status.HTTP_201_CREATED)
async def boc_bai(
    payload: BocBaiIn,
    user: ActiveUser,
    session: DbSession,
    tasks: BackgroundTasks,
    response: Response,
) -> BocBaiOut:
    # Trần chi tiêu: giới hạn lượt bốc theo NGÀY LỊCH giờ Việt Nam.
    hm = await quota.lay_han_muc(session, user)
    if hm.het_han_muc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=quota.thong_diep_het_han_muc(hm),
            headers={**quota.headers(hm), "Retry-After": str(hm.giay_toi_khi_reset)},
        )

    seed_hex, nguyen_lieu = dan_hat_giong(
        question=payload.question,
        points=payload.entropy.points,
        client_nonce=payload.entropy.client_nonce,
        client_ts=payload.entropy.client_ts,
        user_id=user.id,
    )
    nguyen_lieu["source"] = mo_ta_nguon(nguyen_lieu)

    la, nhat_ky = boc_tu_hat(seed_hex)
    deck = lay_deck()

    # Chụp hồ sơ + ký ức MỘT LẦN tại đây. Mọi lời gọi model trong lượt đều dùng
    # ảnh chụp này, nên sửa hồ sơ giữa chừng không phá prefix cache.
    snapshot = await memory.dung_snapshot(session, user)

    reading = Reading(
        user_id=user.id,
        question=payload.question,
        intent=intent_mod.phan_loai(payload.question),
        seed_hex=seed_hex,
        entropy=nguyen_lieu,
        algo_version=ALGO_HIEN_TAI,
        shuffle_log=nhat_ky,
        cards=[x.to_dict() for x in la],
        prompt_version=settings.PROMPT_VERSION,
        deck_hash=deck.hash,
        context_snapshot=snapshot,
        status=STATUS_DRAWING,
        title=payload.question[:160],
    )
    session.add(reading)
    await session.flush()

    # Thống kê lá + chủ đề: Python thuần, không tốn token.
    ten_la = {
        c["card_id"]: (deck.lay(c["card_id"]) or {}).get("name", c["card_id"])
        for c in reading.cards
    }
    await memory.ghi_nhan_luot(session, user.id, reading, ten_la)
    await session.commit()
    await session.refresh(reading)

    # Chạy bù việc tóm tắt ký ức nếu lần trước bị lỡ (scale-to-zero giết
    # background task). Nhờ `summarized_through_id` nên việc này idempotent.
    tasks.add_task(_tom_tat_nen, user.id)

    # Cho client biết còn bao nhiêu lượt, để hiện trước thay vì để người dùng
    # bị chặn đột ngột ở lần bốc kế tiếp.
    hm_sau = await quota.lay_han_muc(session, user)
    response.headers.update(quota.headers(hm_sau))

    return BocBaiOut(
        reading_id=reading.id,
        created_at=reading.created_at,
        question=reading.question,
        intent=reading.intent,
        cards=[LaBocOut(**x.to_dict()) for x in la],
        seed_hex=reading.seed_hex,
        algo_version=reading.algo_version,
        shuffle_log=reading.shuffle_log,
        deck_hash=reading.deck_hash,
        status=reading.status,
    )


@router.get("/readings/{reading_id}/verify", response_model=KiemChungOut)
async def kiem_chung(
    reading_id: uuid.UUID, user: ActiveUser, session: DbSession
) -> KiemChungOut:
    """Bốc lại từ hạt giống đã lưu và so với kết quả đã ghi.

    Chứng minh rằng lá bài không bị sửa sau lưng người dùng, và rằng lượt cũ
    tái lập được y hệt.
    """
    reading = await session.get(Reading, reading_id)
    if reading is None or (reading.user_id != user.id and not user.is_admin):
        raise HTTPException(status_code=404, detail="Không tìm thấy lượt xem bài.")

    la_moi, _ = boc_tu_hat(reading.seed_hex, reading.algo_version)
    stored = [LaBocOut(**c) for c in reading.cards]
    recomputed = [LaBocOut(**x.to_dict()) for x in la_moi]

    # Dẫn lại seed từ nguyên liệu đã lưu (bỏ các khoá phụ không tham gia băm).
    goc = {
        k: reading.entropy.get(k)
        for k in (
            "question",
            "points",
            "client_nonce",
            "client_ts",
            "server_nonce",
            "server_ts_ns",
            "user_id",
        )
    }
    seed_match = tinh_seed(goc) == reading.seed_hex

    return KiemChungOut(
        reading_id=reading.id,
        seed_hex=reading.seed_hex,
        algo_version=reading.algo_version,
        stored=stored,
        recomputed=recomputed,
        match=[s.model_dump() for s in stored] == [r.model_dump() for r in recomputed],
        seed_match=seed_match,
    )
