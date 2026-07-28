"""Khu vực quản trị: tạo/khoá/đổi vai trò/đặt lại mật khẩu người dùng.

Không có tự đăng ký, nên đây là con đường DUY NHẤT để có tài khoản mới.
"""

import uuid
from typing import Any

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import func, select

from app.core.deps import AdminUser, DbSession
from app.models.audit import ACTION_SUA_USER, ACTION_XEM_BAI_DOC, AuditLog
from app.models.memory import UserMemory
from app.models.message import Message
from app.models.reading import Reading
from app.models.user import User
from app.prompts.registry import lay_bo_prompt
from app.schemas.admin import MatKhauMoiOut, SuaUserIn, TaoUserIn, UserAdminOut
from app.services import quota, user_service
from app.settings import settings
from app.tarot.deck import lay_deck

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/users", response_model=list[UserAdminOut])
async def danh_sach_user(_: AdminUser, session: DbSession) -> list[UserAdminOut]:
    # Đếm tổng số lượt và số lượt HÔM NAY của từng người, mỗi thứ một truy vấn.
    dem = (
        select(Reading.user_id, func.count().label("n"))
        .group_by(Reading.user_id)
        .subquery()
    )
    tu_hom_nay, _den = quota._dau_ngay_vn()
    dem_nay = (
        select(Reading.user_id, func.count().label("n"))
        .where(Reading.created_at >= tu_hom_nay)
        .group_by(Reading.user_id)
        .subquery()
    )
    res = await session.execute(
        select(User, func.coalesce(dem.c.n, 0), func.coalesce(dem_nay.c.n, 0))
        .outerjoin(dem, dem.c.user_id == User.id)
        .outerjoin(dem_nay, dem_nay.c.user_id == User.id)
        .order_by(User.created_at.desc())
    )
    return [_ra_don(u, tong=n, hom_nay=hn) for u, n, hn in res.all()]


@router.post("/users", response_model=MatKhauMoiOut, status_code=status.HTTP_201_CREATED)
async def tao_user(payload: TaoUserIn, admin: AdminUser, session: DbSession) -> MatKhauMoiOut:
    try:
        user, mat_khau = await user_service.tao_user(
            session,
            username=payload.username,
            mat_khau=payload.password,
            display_name=payload.display_name,
            role=payload.role,
            nguoi_tao_id=admin.id,
        )
    except user_service.LoiNghiepVu as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=exc.thong_diep
        ) from exc

    return MatKhauMoiOut(user=_ra_don(user), password=mat_khau)


@router.patch("/users/{user_id}", response_model=UserAdminOut)
async def sua_user(
    user_id: uuid.UUID, payload: SuaUserIn, admin: AdminUser, session: DbSession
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
            action=ACTION_SUA_USER,
            target_user_id=user.id,
            meta={
                k: v for k, v in payload.model_dump().items() if v is not None
            },
        )
    )
    await session.commit()
    await session.refresh(user)
    return _ra_don(user)


@router.post("/users/{user_id}/reset-password", response_model=MatKhauMoiOut)
async def reset_mat_khau(
    user_id: uuid.UUID, admin: AdminUser, session: DbSession
) -> MatKhauMoiOut:
    user = await session.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng.")

    mat_khau = await user_service.dat_lai_mat_khau(session, user, nguoi_thao_tac_id=admin.id)
    await session.refresh(user)
    return MatKhauMoiOut(user=_ra_don(user), password=mat_khau)


@router.get("/stats")
async def thong_ke(_: AdminUser, session: DbSession) -> dict[str, Any]:
    """Số lượt, token, TỈ LỆ CACHE-HIT và chi phí ước tính.

    Tỉ lệ cache-hit là thước đo xem thiết kế "tiền tố prompt bất biến" có thật
    sự ăn tiền hay không — cache-hit rẻ hơn cache-miss khoảng 50 lần.
    """
    tong_luot = (
        await session.execute(select(func.count()).select_from(Reading))
    ).scalar_one()

    rows = list(
        (await session.execute(select(Reading.token_usage, Reading.intent))).all()
    )
    hit = miss = out = 0
    theo_chu_de: dict[str, int] = {}
    for usage, intent in rows:
        u = usage or {}
        hit += int(u.get("prompt_cache_hit_tokens", 0) or 0)
        miss += int(u.get("prompt_cache_miss_tokens", 0) or 0)
        out += int(u.get("completion_tokens", 0) or 0)
        if intent:
            theo_chu_de[intent] = theo_chu_de.get(intent, 0) + 1

    # Đơn giá deepseek-v4-flash, USD trên 1 triệu token.
    GIA_HIT, GIA_MISS, GIA_OUT = 0.0028, 0.14, 0.28
    chi_phi = (hit * GIA_HIT + miss * GIA_MISS + out * GIA_OUT) / 1_000_000

    # Top lá hay ra — gom từ card_stats của mọi người dùng.
    dem_la: dict[str, dict[str, Any]] = {}
    for (stats,) in (await session.execute(select(UserMemory.card_stats))).all():
        for cid, v in (stats or {}).items():
            o = dem_la.setdefault(cid, {"n": 0, "name": (v or {}).get("name", cid)})
            o["n"] += int((v or {}).get("n", 0))
    top_la = sorted(dem_la.values(), key=lambda x: -x["n"])[:10]

    return {
        "tong_luot": tong_luot,
        "tong_user": (
            await session.execute(select(func.count()).select_from(User))
        ).scalar_one(),
        "token": {
            "cache_hit": hit,
            "cache_miss": miss,
            "output": out,
            "ti_le_cache_hit": round(100 * hit / (hit + miss), 1) if hit + miss else 0.0,
        },
        "chi_phi_usd_uoc_tinh": round(chi_phi, 4),
        "chi_phi_moi_luot_usd": round(chi_phi / tong_luot, 5) if tong_luot else 0.0,
        "theo_chu_de": theo_chu_de,
        "top_la": top_la,
    }


@router.get("/readings")
async def bai_doc_cua_user(
    admin: AdminUser,
    session: DbSession,
    user_id: uuid.UUID | None = None,
    limit: int = 30,
) -> list[dict[str, Any]]:
    q = select(Reading).order_by(Reading.created_at.desc()).limit(min(limit, 100))
    if user_id:
        q = q.where(Reading.user_id == user_id)
    rows = list((await session.execute(q)).scalars().all())
    deck = lay_deck()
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
                    "name": (deck.lay(c["card_id"]) or {}).get("name", c["card_id"]),
                    "orientation": c["orientation"],
                }
                for c in r.cards
            ],
        }
        for r in rows
    ]


@router.get("/readings/{reading_id}")
async def xem_bai_doc(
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
                action=ACTION_XEM_BAI_DOC,
                target_user_id=r.user_id,
                meta={"reading_id": str(r.id), "question": r.question[:160]},
            )
        )
        await session.commit()

    tin = list(
        (
            await session.execute(
                select(Message)
                .where(Message.reading_id == r.id, Message.visible.is_(True))
                .order_by(Message.seq)
            )
        ).scalars().all()
    )
    deck = lay_deck()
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
                "name": (deck.lay(c["card_id"]) or {}).get("name", c["card_id"]),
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
            for m in tin
        ],
    }


@router.get("/debug/prompt-prefix-hash")
async def kiem_prefix(_: AdminUser) -> dict[str, Any]:
    """Gọi trước và sau khi khởi động lại phải ra CÙNG một giá trị.

    Nếu lệch nghĩa là có gì đó động lọt vào tiền tố tĩnh và cache đã hỏng.
    """
    bo = lay_bo_prompt(settings.PROMPT_VERSION)
    return {
        "prompt_version": bo.version,
        "prompt_hash": bo.prompt_hash,
        "do_dai_ky_tu": len(bo.he_thong_tinh),
        "deck_hash": bo.deck_hash,
    }


def _ra_don(user: User, tong: int = 0, hom_nay: int = 0) -> UserAdminOut:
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
        readings_count=tong,
        daily_limit=user.daily_limit,
        gioi_han_hieu_luc=quota.gioi_han_cua(user),
        da_dung_hom_nay=hom_nay,
    )
