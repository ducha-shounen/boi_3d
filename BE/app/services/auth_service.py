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
    hash_refresh_token,
    verify_password,
    generate_refresh_token,
)
from app.models.auth import RefreshToken
from app.models.user import User
from app.settings import settings

MAX_FAILED_LOGIN_ATTEMPTS = 5
LOCKOUT_DURATION = timedelta(minutes=15)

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
ROTATION_GRACE_PERIOD = timedelta(seconds=20)


class LoginError(Exception):
    """Sai tài khoản/mật khẩu, hoặc tài khoản bị khoá."""

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


async def authenticate(session: AsyncSession, username: str, password: str) -> User:
    username = username.strip().lower()
    res = await session.execute(select(User).where(User.username == username))
    user = res.scalar_one_or_none()

    now = datetime.now(UTC)

    # Thông điệp cố tình mơ hồ: không tiết lộ username nào có tồn tại hay không.
    mo_ho = "Tên đăng nhập hoặc mật khẩu không đúng."

    if user is None:
        # Vẫn băm một chuỗi giả để thời gian phản hồi không lộ việc user tồn tại.
        verify_password(password, "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAA")
        raise LoginError(mo_ho)

    if user.locked_until is not None and user.locked_until > now:
        remaining = int((user.locked_until - now).total_seconds() // 60) + 1
        raise LoginError(f"Tài khoản tạm khoá do sai nhiều lần. Thử lại sau {remaining} phút.")

    if not user.is_active:
        raise LoginError("Tài khoản đã bị khoá.")

    if not verify_password(password, user.password_hash):
        user.failed_login_count += 1
        if user.failed_login_count >= MAX_FAILED_LOGIN_ATTEMPTS:
            user.locked_until = now + LOCKOUT_DURATION
            user.failed_login_count = 0
        session.add(user)
        await session.commit()
        raise LoginError(mo_ho)

    user.failed_login_count = 0
    user.locked_until = None
    user.last_login_at = now
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return user


async def issue_refresh_token(
    session: AsyncSession,
    user_id: uuid.UUID,
    user_agent: str | None = None,
    replaces: RefreshToken | None = None,
) -> str:
    """Sinh refresh token mới, trả về chuỗi gốc để đặt vào cookie."""
    raw, token_hash = generate_refresh_token()
    record = RefreshToken(
        user_id=user_id,
        token_hash=token_hash,
        expires_at=datetime.now(UTC) + timedelta(days=settings.REFRESH_TOKEN_DAYS),
        user_agent=(user_agent or "")[:255] or None,
    )
    session.add(record)
    await session.flush()

    if replaces is not None:
        replaces.revoked_at = datetime.now(UTC)
        replaces.replaced_by_id = record.id
        session.add(replaces)

    await session.commit()
    return raw


async def rotate_refresh_token(
    session: AsyncSession, raw: str, user_agent: str | None = None
) -> tuple[User, str]:
    """Đổi refresh token cũ lấy token mới. Trả (user, refresh token mới)."""
    token_hash = hash_refresh_token(raw)
    res = await session.execute(
        select(RefreshToken).where(RefreshToken.token_hash == token_hash)
    )
    record = res.scalar_one_or_none()

    if record is None:
        raise LoginError("Phiên không hợp lệ, đăng nhập lại nhé.")

    now = datetime.now(UTC)

    if record.revoked_at is not None:
        thay_the = (
            await session.get(RefreshToken, record.replaced_by_id)
            if record.replaced_by_id
            else None
        )
        within_grace_period = now - record.revoked_at <= ROTATION_GRACE_PERIOD
        replacement_alive = (
            thay_the is not None
            and thay_the.revoked_at is None
            and thay_the.expires_at > now
        )

        if within_grace_period and replacement_alive:
            # Đua request hợp lệ (hai tab / gửi lại / StrictMode). Cấp phiên mới
            # từ chính bản thay thế, không đụng gì tới cả chuỗi.
            user = await session.get(User, record.user_id)
            if user is None or not user.is_active:
                raise LoginError("Tài khoản không còn hoạt động.")
            new_raw_token = await issue_refresh_token(
                session, user.id, user_agent=user_agent, replaces=thay_the
            )
            return user, new_raw_token

        # Ngoài cửa sổ ân hạn → coi như token bị đánh cắp. Thu hồi TOÀN BỘ.
        await revoke_all(session, record.user_id)
        raise LoginError("Phiên đã bị thu hồi vì lý do an toàn. Đăng nhập lại nhé.")

    if record.expires_at <= now:
        raise LoginError("Phiên đã hết hạn, đăng nhập lại nhé.")

    user = await session.get(User, record.user_id)
    if user is None or not user.is_active:
        raise LoginError("Tài khoản không còn hoạt động.")

    new_raw_token = await issue_refresh_token(
        session, user.id, user_agent=user_agent, replaces=record
    )
    return user, new_raw_token


async def revoke(session: AsyncSession, raw: str) -> None:
    token_hash = hash_refresh_token(raw)
    await session.execute(
        update(RefreshToken)
        .where(RefreshToken.token_hash == token_hash, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=datetime.now(UTC))
    )
    await session.commit()


async def revoke_all(session: AsyncSession, user_id: uuid.UUID) -> None:
    await session.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=datetime.now(UTC))
    )
    await session.commit()
