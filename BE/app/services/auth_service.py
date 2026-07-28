"""Nghiệp vụ đăng nhập / làm mới phiên.

Ba điểm đáng chú ý:
1. Chống dò mật khẩu bằng `failed_login_count` + `locked_until` ngay trong bảng
   users — hoạt động xuyên nhiều replica, không cần Redis.
2. Refresh token XOAY VÒNG: mỗi lần dùng sinh token mới và đánh dấu token cũ đã
   bị thay thế. Nếu một token đã bị thay thế mà vẫn được dùng lại → có kẻ đánh
   cắp → thu hồi toàn bộ phiên của người đó.
3. Token gốc không bao giờ chạm DB; chỉ lưu sha256.
"""

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import (
    bam_refresh_token,
    kiem_mat_khau,
    sinh_refresh_token,
)
from app.models.auth import RefreshToken
from app.models.user import User
from app.settings import settings

SO_LAN_SAI_TOI_DA = 5
THOI_GIAN_KHOA = timedelta(minutes=15)

# Cửa sổ ân hạn khi một refresh token ĐÃ bị thay thế lại được gửi lên.
#
# Trong đời thực, hai request có thể cùng mang một token cũ mà không hề có kẻ
# tấn công nào: hai tab mở song song, mạng chập chờn phải gửi lại, hoặc React
# <StrictMode> chạy effect hai lần. Nếu cứ thấy tái sử dụng là thu hồi cả chuỗi
# thì người dùng bị đá ra oan.
#
# Quy ước: token bị thay thế trong vòng GRACE giây, mà bản thay thế vẫn còn
# sống → coi là đua hợp lệ, cấp lại phiên từ bản thay thế đó. Quá GRACE mới coi
# là dấu hiệu bị đánh cắp và thu hồi toàn bộ.
AN_HAN_XOAY_VONG = timedelta(seconds=20)


class LoiDangNhap(Exception):
    """Sai tài khoản/mật khẩu, hoặc tài khoản bị khoá."""

    def __init__(self, thong_diep: str) -> None:
        super().__init__(thong_diep)
        self.thong_diep = thong_diep


async def xac_thuc(session: AsyncSession, username: str, mat_khau: str) -> User:
    username = username.strip().lower()
    res = await session.execute(select(User).where(User.username == username))
    user = res.scalar_one_or_none()

    now = datetime.now(UTC)

    # Thông điệp cố tình mơ hồ: không tiết lộ username nào có tồn tại hay không.
    mo_ho = "Tên đăng nhập hoặc mật khẩu không đúng."

    if user is None:
        # Vẫn băm một chuỗi giả để thời gian phản hồi không lộ việc user tồn tại.
        kiem_mat_khau(mat_khau, "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAA")
        raise LoiDangNhap(mo_ho)

    if user.locked_until is not None and user.locked_until > now:
        con_lai = int((user.locked_until - now).total_seconds() // 60) + 1
        raise LoiDangNhap(f"Tài khoản tạm khoá do sai nhiều lần. Thử lại sau {con_lai} phút.")

    if not user.is_active:
        raise LoiDangNhap("Tài khoản đã bị khoá.")

    if not kiem_mat_khau(mat_khau, user.password_hash):
        user.failed_login_count += 1
        if user.failed_login_count >= SO_LAN_SAI_TOI_DA:
            user.locked_until = now + THOI_GIAN_KHOA
            user.failed_login_count = 0
        session.add(user)
        await session.commit()
        raise LoiDangNhap(mo_ho)

    user.failed_login_count = 0
    user.locked_until = None
    user.last_login_at = now
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return user


async def cap_refresh_token(
    session: AsyncSession,
    user_id: uuid.UUID,
    user_agent: str | None = None,
    thay_the_cho: RefreshToken | None = None,
) -> str:
    """Sinh refresh token mới, trả về chuỗi gốc để đặt vào cookie."""
    raw, token_hash = sinh_refresh_token()
    ban_ghi = RefreshToken(
        user_id=user_id,
        token_hash=token_hash,
        expires_at=datetime.now(UTC) + timedelta(days=settings.REFRESH_TOKEN_DAYS),
        user_agent=(user_agent or "")[:255] or None,
    )
    session.add(ban_ghi)
    await session.flush()

    if thay_the_cho is not None:
        thay_the_cho.revoked_at = datetime.now(UTC)
        thay_the_cho.replaced_by_id = ban_ghi.id
        session.add(thay_the_cho)

    await session.commit()
    return raw


async def doi_refresh_token(
    session: AsyncSession, raw: str, user_agent: str | None = None
) -> tuple[User, str]:
    """Đổi refresh token cũ lấy token mới. Trả (user, refresh token mới)."""
    token_hash = bam_refresh_token(raw)
    res = await session.execute(
        select(RefreshToken).where(RefreshToken.token_hash == token_hash)
    )
    ban_ghi = res.scalar_one_or_none()

    if ban_ghi is None:
        raise LoiDangNhap("Phiên không hợp lệ, đăng nhập lại nhé.")

    now = datetime.now(UTC)

    if ban_ghi.revoked_at is not None:
        thay_the = (
            await session.get(RefreshToken, ban_ghi.replaced_by_id)
            if ban_ghi.replaced_by_id
            else None
        )
        trong_an_han = now - ban_ghi.revoked_at <= AN_HAN_XOAY_VONG
        con_song = (
            thay_the is not None
            and thay_the.revoked_at is None
            and thay_the.expires_at > now
        )

        if trong_an_han and con_song:
            # Đua request hợp lệ (hai tab / gửi lại / StrictMode). Cấp phiên mới
            # từ chính bản thay thế, không đụng gì tới cả chuỗi.
            user = await session.get(User, ban_ghi.user_id)
            if user is None or not user.is_active:
                raise LoiDangNhap("Tài khoản không còn hoạt động.")
            raw_moi = await cap_refresh_token(
                session, user.id, user_agent=user_agent, thay_the_cho=thay_the
            )
            return user, raw_moi

        # Ngoài cửa sổ ân hạn → coi như token bị đánh cắp. Thu hồi TOÀN BỘ.
        await thu_hoi_tat_ca(session, ban_ghi.user_id)
        raise LoiDangNhap("Phiên đã bị thu hồi vì lý do an toàn. Đăng nhập lại nhé.")

    if ban_ghi.expires_at <= now:
        raise LoiDangNhap("Phiên đã hết hạn, đăng nhập lại nhé.")

    user = await session.get(User, ban_ghi.user_id)
    if user is None or not user.is_active:
        raise LoiDangNhap("Tài khoản không còn hoạt động.")

    raw_moi = await cap_refresh_token(
        session, user.id, user_agent=user_agent, thay_the_cho=ban_ghi
    )
    return user, raw_moi


async def thu_hoi(session: AsyncSession, raw: str) -> None:
    token_hash = bam_refresh_token(raw)
    await session.execute(
        update(RefreshToken)
        .where(RefreshToken.token_hash == token_hash, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=datetime.now(UTC))
    )
    await session.commit()


async def thu_hoi_tat_ca(session: AsyncSession, user_id: uuid.UUID) -> None:
    await session.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=datetime.now(UTC))
    )
    await session.commit()
