"""Ảnh đại diện công khai, trả về dạng bytes ảnh chứ không phải base64.

Bảng xếp hạng và bảng quản trị hiển thị hàng chục người một lúc. Nhồi base64
vào JSON là vài trăm KB mỗi lần tải; ở đây mỗi dòng JSON chỉ mang `has_avatar`
và `avatar_version`, còn ảnh do thẻ <img> tự xin và trình duyệt tự cache.

Cố ý KHÔNG đòi Bearer token: thẻ <img> không gắn được header Authorization, và
cookie refresh bị giới hạn ở /api/auth nên cũng không tới đây. Thứ bảo vệ là
chính UUID không đoán được, và thứ lộ ra cũng chỉ là ảnh đại diện.
"""

import uuid

from fastapi import APIRouter, HTTPException, Response

from app.core.deps import DbSession
from app.services import avatar_service

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/{user_id}/avatar")
async def get_user_avatar(user_id: uuid.UUID, session: DbSession, v: int = 0) -> Response:
    """Tham số `v` không được đọc — nó chỉ để đổi URL mỗi khi ảnh đổi, nhờ vậy
    mới dám đặt cache immutable."""
    row = await avatar_service.get_avatar(session, user_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Không có ảnh đại diện.")

    try:
        _, raw = avatar_service.parse_data_url(row.data_url)
    except avatar_service.AvatarError as exc:
        raise HTTPException(status_code=404, detail="Ảnh đại diện không đọc được.") from exc

    return Response(
        content=raw,
        media_type=row.mime,
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )
