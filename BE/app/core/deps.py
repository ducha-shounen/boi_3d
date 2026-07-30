"""Dependency dùng chung: lấy user hiện tại từ Bearer token, chặn theo vai trò."""

import uuid
from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import decode_access_token
from app.db import get_session
from app.models.user import ROLE_ADMIN, User

# auto_error=False để tự trả thông điệp tiếng Việt thay vì "Not authenticated".
bearer = HTTPBearer(auto_error=False)


def _unauthorized_error(get_reading_detail: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=get_reading_detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


async def get_current_user(
    cred: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
    session: Annotated[AsyncSession, Depends(get_session)],
) -> User:
    if cred is None:
        raise _unauthorized_error("Bạn cần đăng nhập.")

    payload = decode_access_token(cred.credentials)
    if payload is None:
        raise _unauthorized_error("Phiên đã hết hạn, đăng nhập lại nhé.")

    try:
        user_id = uuid.UUID(payload["sub"])
    except (KeyError, ValueError):
        raise _unauthorized_error("Token không hợp lệ.") from None

    user = await session.get(User, user_id)
    if user is None:
        raise _unauthorized_error("Tài khoản không tồn tại.")
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Tài khoản đã bị khoá."
        )
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


async def require_admin(user: CurrentUser) -> User:
    if not user.is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Chỉ quản trị viên mới dùng được chức năng này.",
        )
    return user


AdminUser = Annotated[User, Depends(require_admin)]


async def require_password_changed(user: CurrentUser) -> User:
    """Chặn mọi chức năng chính cho tới khi người dùng đổi mật khẩu tạm."""
    if user.must_change_password:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn cần đổi mật khẩu trước khi tiếp tục.",
        )
    return user


ActiveUser = Annotated[User, Depends(require_password_changed)]
DbSession = Annotated[AsyncSession, Depends(get_session)]
