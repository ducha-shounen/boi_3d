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
from app.services import reading_service as rs
from app.models.reading import STATUS_DRAWING, Reading
from app.schemas.tarot import DrawCardsIn, DrawCardsOut, VerifyOut, DrawnCardOut
from app.settings import settings
from app.tarot import intent as intent_mod
from app.tarot.deck import get_deck
from app.tarot.entropy import derive_seed, describe_source, compute_seed
from app.tarot.shuffle import CURRENT_ALGO_VERSION, draw_from_seed

log = logging.getLogger("astra.tarot")

router = APIRouter(prefix="/tarot", tags=["tarot"])


async def _summarize_memory_in_background(user_id: uuid.UUID) -> None:
    """Cập nhật ký ức ở nền, dùng session riêng (session của request đã đóng)."""
    try:
        async with SessionLocal() as s:
            await memory.update_rolling_summary(s, user_id)
    except Exception:
        log.exception("Tóm tắt ký ức ở nền thất bại — lần sau sẽ chạy bù.")


@router.post("/draw", response_model=DrawCardsOut, status_code=status.HTTP_201_CREATED)
async def draw_cards(
    payload: DrawCardsIn,
    user: ActiveUser,
    session: DbSession,
    tasks: BackgroundTasks,
    response: Response,
) -> DrawCardsOut:
    # Trần chi tiêu: giới hạn lượt bốc theo NGÀY LỊCH giờ Việt Nam.
    quota_status = await quota.get_quota_status(session, user)
    if quota_status.exhausted:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=quota.quota_exhausted_message(quota_status),
            headers={**quota.headers(quota_status), "Retry-After": str(quota_status.seconds_until_reset)},
        )

    seed_hex, material = derive_seed(
        question=payload.question,
        points=payload.entropy.points,
        client_nonce=payload.entropy.client_nonce,
        client_ts=payload.entropy.client_ts,
        user_id=user.id,
    )
    material["source"] = describe_source(material)

    drawn_cards, shuffle_log = draw_from_seed(seed_hex)
    deck = get_deck()

    # Chụp hồ sơ + ký ức MỘT LẦN tại đây. Mọi lời gọi model trong lượt đều dùng
    # ảnh chụp này, nên sửa hồ sơ giữa chừng không phá prefix cache.
    snapshot = await memory.build_snapshot(session, user)

    reading = Reading(
        user_id=user.id,
        question=payload.question,
        intent=intent_mod.classify(payload.question),
        seed_hex=seed_hex,
        entropy=material,
        algo_version=CURRENT_ALGO_VERSION,
        shuffle_log=shuffle_log,
        cards=[x.to_dict() for x in drawn_cards],
        prompt_version=settings.PROMPT_VERSION,
        deck_hash=deck.hash,
        context_snapshot=snapshot,
        status=STATUS_DRAWING,
        title=payload.question[:160],
    )
    session.add(reading)
    await session.flush()

    # Thống kê lá + chủ đề: Python thuần, không tốn token.
    card_names = {
        c["card_id"]: (deck.get(c["card_id"]) or {}).get("name", c["card_id"])
        for c in reading.cards
    }
    await memory.record_turn(session, user.id, reading, card_names)
    await session.commit()
    await session.refresh(reading)

    # Chạy bù việc tóm tắt ký ức nếu lần trước bị lỡ (scale-to-zero giết
    # background task). Nhờ `summarized_through_id` nên việc này idempotent.
    tasks.add_task(_summarize_memory_in_background, user.id)

    # Cho client biết còn bao nhiêu lượt, để hiện trước thay vì để người dùng
    # bị chặn đột ngột ở lần bốc kế tiếp.
    quota_status_after = await quota.get_quota_status(session, user)
    response.headers.update(quota.headers(quota_status_after))

    return DrawCardsOut(
        reading_id=reading.id,
        created_at=reading.created_at,
        question=reading.question,
        intent=reading.intent,
        cards=[DrawnCardOut(**x.to_dict()) for x in drawn_cards],
        seed_hex=reading.seed_hex,
        algo_version=reading.algo_version,
        shuffle_log=reading.shuffle_log,
        deck_hash=reading.deck_hash,
        status=reading.status,
    )


@router.get("/readings/{reading_id}/verify", response_model=VerifyOut)
async def verify_reading(
    reading_id: uuid.UUID, user: ActiveUser, session: DbSession
) -> VerifyOut:
    """Bốc lại từ hạt giống đã lưu và so với kết quả đã ghi.

    Chứng minh rằng lá bài không bị sửa sau lưng người dùng, và rằng lượt cũ
    tái lập được y hệt.
    """
    reading = await rs.get_owned_reading(session, reading_id, user, allow_admin=True)

    recomputed_cards, _ = draw_from_seed(reading.seed_hex, reading.algo_version)
    stored = [DrawnCardOut(**c) for c in reading.cards]
    recomputed = [DrawnCardOut(**x.to_dict()) for x in recomputed_cards]

    # Dẫn lại seed từ nguyên liệu đã lưu (bỏ các khoá phụ không tham gia băm).
    original_material = {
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
    seed_match = compute_seed(original_material) == reading.seed_hex

    return VerifyOut(
        reading_id=reading.id,
        seed_hex=reading.seed_hex,
        algo_version=reading.algo_version,
        stored=stored,
        recomputed=recomputed,
        match=[s.model_dump() for s in stored] == [r.model_dump() for r in recomputed],
        seed_match=seed_match,
    )
