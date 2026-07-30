"""Khu vực quản trị: tạo/khoá/đổi vai trò/đặt lại mật khẩu người dùng.

Không có tự đăng ký, nên đây là con đường DUY NHẤT để có tài khoản mới.
"""

import uuid
from typing import Any

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import func, select

from app.core.deps import AdminUser, DbSession
from app.models.audit import ACTION_UPDATE_USER, ACTION_VIEW_READING, AuditLog
from app.models.memory import UserMemory
from app.models.message import Message
from app.models.reading import Reading
from app.models.user import User
from app.prompts.registry import get_prompt_bundle
from app.schemas.admin import NewPasswordOut, UpdateUserIn, CreateUserIn, UserAdminOut
from app.services import quota, user_service
from app.settings import settings
from app.tarot.deck import get_deck

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/users", response_model=list[UserAdminOut])
async def list_users(_: AdminUser, session: DbSession) -> list[UserAdminOut]:
    # Đếm tổng số lượt và số lượt HÔM NAY của từng người, mỗi thứ một truy vấn.
    count = (
        select(Reading.user_id, func.count().label("n"))
        .group_by(Reading.user_id)
        .subquery()
    )
    today_start, _today_end = quota._start_of_day_vn()
    count_today = (
        select(Reading.user_id, func.count().label("n"))
        .where(Reading.created_at >= today_start)
        .group_by(Reading.user_id)
        .subquery()
    )
    res = await session.execute(
        select(User, func.coalesce(count.c.n, 0), func.coalesce(count_today.c.n, 0))
        .outerjoin(count, count.c.user_id == User.id)
        .outerjoin(count_today, count_today.c.user_id == User.id)
        .order_by(User.created_at.desc())
    )
    return [_to_user_admin_out(u, total_readings=n, used_today=hn) for u, n, hn in res.all()]


@router.post("/users", response_model=NewPasswordOut, status_code=status.HTTP_201_CREATED)
async def create_user(payload: CreateUserIn, admin: AdminUser, session: DbSession) -> NewPasswordOut:
    try:
        user, password = await user_service.create_user(
            session,
            username=payload.username,
            password=payload.password,
            display_name=payload.display_name,
            role=payload.role,
            created_by_id=admin.id,
        )
    except user_service.BusinessError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=exc.message
        ) from exc

    return NewPasswordOut(user=_to_user_admin_out(user), password=password)


@router.patch("/users/{user_id}", response_model=UserAdminOut)
async def update_user(
    user_id: uuid.UUID, payload: UpdateUserIn, admin: AdminUser, session: DbSession
) -> UserAdminOut:
    user = await session.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng.")

    # Không cho tự khoá mình hoặc tự hạ quyền — tránh khoá cửa nhốt chính mình
    # ra ngoài khi chỉ có một admin.
    if user.id == admin.id:
        if payload.is_active is False:
            raise HTTPException(status_code=400, detail="Không thể tự khoá tài khoản của mình.")
        if payload.role is not None and payload.role != user.role:
            raise HTTPException(status_code=400, detail="Không thể tự đổi vai trò của mình.")

    if payload.display_name is not None:
        user.display_name = payload.display_name
    if payload.is_active is not None:
        user.is_active = payload.is_active
        if payload.is_active:
            user.failed_login_count = 0
            user.locked_until = None
    if payload.role is not None:
        user.role = payload.role
    if payload.daily_limit is not None:
        # -1 là quy ước "quay về mặc định hệ thống" → lưu NULL.
        user.daily_limit = None if payload.daily_limit < 0 else payload.daily_limit

    session.add(user)
    session.add(
        AuditLog(
            actor_id=admin.id,
            action=ACTION_UPDATE_USER,
            target_user_id=user.id,
            meta={
                k: v for k, v in payload.model_dump().items() if v is not None
            },
        )
    )
    await session.commit()
    await session.refresh(user)
    return _to_user_admin_out(user)


@router.post("/users/{user_id}/reset-password", response_model=NewPasswordOut)
async def reset_password(
    user_id: uuid.UUID, admin: AdminUser, session: DbSession
) -> NewPasswordOut:
    user = await session.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng.")

    password = await user_service.reset_password(session, user, actor_id=admin.id)
    await session.refresh(user)
    return NewPasswordOut(user=_to_user_admin_out(user), password=password)


@router.get("/stats")
async def stats(_: AdminUser, session: DbSession) -> dict[str, Any]:
    """Số lượt, token, TỈ LỆ CACHE-HIT và chi phí ước tính.

    Tỉ lệ cache-hit là thước đo xem thiết kế "tiền tố prompt bất biến" có thật
    sự ăn tiền hay không — cache-hit rẻ hơn cache-miss khoảng 50 lần.
    """
    total_readings = (
        await session.execute(select(func.count()).select_from(Reading))
    ).scalar_one()

    rows = list(
        (await session.execute(select(Reading.token_usage, Reading.intent))).all()
    )
    hit = miss = out = 0
    by_intent: dict[str, int] = {}
    for usage, intent in rows:
        u = usage or {}
        hit += int(u.get("prompt_cache_hit_tokens", 0) or 0)
        miss += int(u.get("prompt_cache_miss_tokens", 0) or 0)
        out += int(u.get("completion_tokens", 0) or 0)
        if intent:
            by_intent[intent] = by_intent.get(intent, 0) + 1

    # Đơn giá deepseek-v4-flash, USD trên 1 triệu token.
    PRICE_HIT, PRICE_MISS, PRICE_OUT = 0.0028, 0.14, 0.28
    estimated_cost = (hit * PRICE_HIT + miss * PRICE_MISS + out * PRICE_OUT) / 1_000_000

    # Top lá hay ra — gom từ card_stats của mọi người dùng.
    card_counts: dict[str, dict[str, Any]] = {}
    for (stats,) in (await session.execute(select(UserMemory.card_stats))).all():
        for cid, v in (stats or {}).items():
            o = card_counts.setdefault(cid, {"count": 0, "name": (v or {}).get("name", cid)})
            o["count"] += int((v or {}).get("count", 0))
    top_cards = sorted(card_counts.values(), key=lambda x: -x["count"])[:10]

    return {
        "total_readings": total_readings,
        "total_users": (
            await session.execute(select(func.count()).select_from(User))
        ).scalar_one(),
        "token": {
            "cache_hit": hit,
            "cache_miss": miss,
            "output": out,
            "cache_hit_rate": round(100 * hit / (hit + miss), 1) if hit + miss else 0.0,
        },
        "estimated_cost_usd": round(estimated_cost, 4),
        "cost_per_reading_usd": round(estimated_cost / total_readings, 5) if total_readings else 0.0,
        "by_intent": by_intent,
        "top_cards": top_cards,
    }


@router.get("/readings")
async def list_user_readings(
    admin: AdminUser,
    session: DbSession,
    user_id: uuid.UUID | None = None,
    limit: int = 30,
) -> list[dict[str, Any]]:
    q = select(Reading).order_by(Reading.created_at.desc()).limit(min(limit, 100))
    if user_id:
        q = q.where(Reading.user_id == user_id)
    rows = list((await session.execute(q)).scalars().all())
    deck = get_deck()
    return [
        {
            "id": str(r.id),
            "user_id": str(r.user_id),
            "created_at": r.created_at.isoformat(),
            "question": r.question,
            "intent": r.intent,
            "status": r.status,
            "flags": r.flags,
            "token_usage": r.token_usage,
            "cards": [
                {
                    "position": c["position"],
                    "name": (deck.get(c["card_id"]) or {}).get("name", c["card_id"]),
                    "orientation": c["orientation"],
                }
                for c in r.cards
            ],
        }
        for r in rows
    ]


@router.get("/readings/{reading_id}")
async def get_user_reading(
    reading_id: uuid.UUID, admin: AdminUser, session: DbSession
) -> dict[str, Any]:
    """Admin đọc được toàn bộ nội dung bài đọc của người khác.

    Tarot thường chứa chuyện rất riêng tư, nên MỖI LẦN mở đều để lại dấu vết
    trong audit_log — người dùng có quyền biết ai đã đọc gì.
    """
    r = await session.get(Reading, reading_id)
    if r is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy lượt xem bài.")

    if r.user_id != admin.id:
        session.add(
            AuditLog(
                actor_id=admin.id,
                action=ACTION_VIEW_READING,
                target_user_id=r.user_id,
                meta={"reading_id": str(r.id), "question": r.question[:160]},
            )
        )
        await session.commit()

    messages = list(
        (
            await session.execute(
                select(Message)
                .where(Message.reading_id == r.id, Message.visible.is_(True))
                .order_by(Message.seq)
            )
        ).scalars().all()
    )
    deck = get_deck()
    return {
        "id": str(r.id),
        "user_id": str(r.user_id),
        "created_at": r.created_at.isoformat(),
        "question": r.question,
        "intent": r.intent,
        "seed_hex": r.seed_hex,
        "prompt_version": r.prompt_version,
        "prompt_hash": r.prompt_hash,
        "model": r.model,
        "token_usage": r.token_usage,
        "flags": r.flags,
        "cards": [
            {
                "position": c["position"],
                "name": (deck.get(c["card_id"]) or {}).get("name", c["card_id"]),
                "orientation": c["orientation"],
            }
            for c in r.cards
        ],
        "messages": [
            {
                "seq": m.seq,
                "role": m.role,
                "phase": m.phase,
                "content": m.display_text or m.content,
            }
            for m in messages
        ],
    }


@router.get("/debug/prompt-prefix-hash")
async def debug_prompt_prefix_hash(_: AdminUser) -> dict[str, Any]:
    """Gọi trước và sau khi khởi động lại phải ra CÙNG một giá trị.

    Nếu lệch nghĩa là có gì đó động lọt vào tiền tố tĩnh và cache đã hỏng.
    """
    prompt_bundle = get_prompt_bundle(settings.PROMPT_VERSION)
    return {
        "prompt_version": prompt_bundle.version,
        "prompt_hash": prompt_bundle.prompt_hash,
        "do_dai_ky_tu": len(prompt_bundle.system_static),
        "deck_hash": prompt_bundle.deck_hash,
    }


def _to_user_admin_out(user: User, total_readings: int = 0, used_today: int = 0) -> UserAdminOut:
    return UserAdminOut(
        id=user.id,
        username=user.username,
        display_name=user.display_name,
        role=user.role,
        is_active=user.is_active,
        must_change_password=user.must_change_password,
        created_at=user.created_at,
        last_login_at=user.last_login_at,
        locked_until=user.locked_until,
        readings_count=total_readings,
        daily_limit=user.daily_limit,
        effective_daily_limit=quota.limit_for(user),
        used_today=used_today,
    )
