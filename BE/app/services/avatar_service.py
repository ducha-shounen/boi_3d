"""Ảnh đại diện lưu dạng data URI base64 ngay trong Postgres.

Không dùng Pillow để đọc kích thước ảnh: thêm một dependency nhị phân nặng chỉ
để lấy hai con số là không đáng, trong khi ba lớp chặn dưới đây đã đủ —
`max_length` của pydantic chặn trước khi decode, trần byte chặn sau khi decode,
và magic-byte chặn kiểu ảnh khai man trong data URI.
"""

import base64
import binascii
import re
import uuid
from collections.abc import Callable

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.avatar import UserAvatar
from app.models.base import now_utc
from app.models.user import User

MAX_AVATAR_BYTES = 48 * 1024
# 48KB nhị phân nở ra ~64KB base64; phần dư dành cho tiền tố và xuống dòng.
MAX_DATA_URL_CHARS = 80_000
ALLOWED_AVATAR_MIME = ("image/webp", "image/png", "image/jpeg")

_DATA_URL_RE = re.compile(r"^data:(image/(?:webp|png|jpeg));base64,([A-Za-z0-9+/=\s]+)$")

_MAGIC: dict[str, Callable[[bytes], bool]] = {
    "image/png": lambda b: b[:8] == b"\x89PNG\r\n\x1a\n",
    "image/jpeg": lambda b: b[:3] == b"\xff\xd8\xff",
    "image/webp": lambda b: b[:4] == b"RIFF" and b[8:12] == b"WEBP",
}


class AvatarError(Exception):
    """Ảnh không dùng được — thông điệp đã sẵn sàng cho người dùng đọc."""


def parse_data_url(data_url: str) -> tuple[str, bytes]:
    """Tách data URI thành (mime, bytes ảnh thô)."""
    text = data_url.strip()
    if len(text) > MAX_DATA_URL_CHARS:
        raise AvatarError("Ảnh quá nặng. Hãy chọn ảnh nhỏ hơn.")

    match = _DATA_URL_RE.match(text)
    if match is None:
        raise AvatarError("Chỉ nhận ảnh WEBP, PNG hoặc JPEG.")

    mime, payload = match.group(1), match.group(2)
    try:
        raw = base64.b64decode(payload, validate=False)
    except (binascii.Error, ValueError) as exc:
        raise AvatarError("Dữ liệu ảnh bị hỏng.") from exc

    if not raw:
        raise AvatarError("Dữ liệu ảnh trống.")
    if len(raw) > MAX_AVATAR_BYTES:
        raise AvatarError("Ảnh quá nặng. Hãy chọn ảnh nhỏ hơn.")
    if not _MAGIC[mime](raw):
        raise AvatarError("Nội dung ảnh không khớp với định dạng khai báo.")

    return mime, raw


async def get_avatar(session: AsyncSession, user_id: uuid.UUID) -> UserAvatar | None:
    return (
        await session.execute(select(UserAvatar).where(UserAvatar.user_id == user_id))
    ).scalar_one_or_none()


async def set_avatar(session: AsyncSession, user: User, data_url: str) -> None:
    """Ghi đè ảnh và tăng avatar_version. Không commit — để tầng gọi quyết định."""
    mime, raw = parse_data_url(data_url)

    row = await get_avatar(session, user.id)
    if row is None:
        row = UserAvatar(user_id=user.id, data_url=data_url, mime=mime, byte_size=len(raw))
    else:
        row.data_url = data_url
        row.mime = mime
        row.byte_size = len(raw)
        row.updated_at = now_utc()
    session.add(row)

    user.avatar_version += 1
    user.has_avatar = True
    session.add(user)


async def clear_avatar(session: AsyncSession, user: User) -> None:
    """Xoá ảnh nhưng GIỮ avatar_version tiếp tục tăng — nếu quay lại con số cũ,
    cache của trình duyệt sẽ dọn lại đúng tấm ảnh vừa xoá."""
    await session.execute(delete(UserAvatar).where(UserAvatar.user_id == user.id))
    user.avatar_version += 1
    user.has_avatar = False
    session.add(user)
