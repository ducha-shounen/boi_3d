"""Đăng nhập, làm mới phiên, đăng xuất, đổi mật khẩu.

KHÔNG có endpoint tự đăng ký — tài khoản chỉ do quản trị viên tạo.

Refresh token đi bằng cookie HttpOnly để JavaScript không đọc được (chống XSS).
Access token trả trong body và frontend giữ trong RAM, không đưa vào
localStorage.
"""

from fastapi import APIRouter, HTTPException, Request, Response, status

from app.core.deps import CurrentUser, DbSession
from app.core.security import hash_password, verify_password, create_access_token
from app.schemas.auth import LoginIn, ChangePasswordIn, TokenOut, UserOut
from app.services import auth_service
from app.settings import settings

router = APIRouter(prefix="/auth", tags=["auth"])

COOKIE_NAME = "astra_refresh"
# Giới hạn cookie ở đúng nhánh /api/auth — mọi request khác không mang nó theo.
COOKIE_PATH = "/api/auth"


def _set_cookie(response: Response, raw: str) -> None:
    response.set_cookie(
        key=COOKIE_NAME,
        value=raw,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        path=COOKIE_PATH,
        max_age=settings.REFRESH_TOKEN_DAYS * 24 * 3600,
    )


def _clear_cookie(response: Response) -> None:
    response.delete_cookie(key=COOKIE_NAME, path=COOKIE_PATH)


def _user_out(user) -> UserOut:  # noqa: ANN001 — app.models.user.User
    return UserOut(
        id=user.id,
        username=user.username,
        role=user.role,
        display_name=user.display_name,
        must_change_password=user.must_change_password,
        is_active=user.is_active,
    )


@router.post("/login", response_model=TokenOut)
async def login(
    payload: LoginIn, request: Request, response: Response, session: DbSession
) -> TokenOut:
    try:
        user = await auth_service.authenticate(session, payload.username, payload.password)
    except auth_service.LoginError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail=exc.message
        ) from exc

    raw = await auth_service.issue_refresh_token(
        session, user.id, user_agent=request.headers.get("user-agent")
    )
    _set_cookie(response, raw)

    token, expires_in = create_access_token(user.id, user.role)
    return TokenOut(access_token=token, expires_in=expires_in, user=_user_out(user))


@router.post("/refresh", response_model=TokenOut)
async def refresh(request: Request, response: Response, session: DbSession) -> TokenOut:
    old_raw_token = request.cookies.get(COOKIE_NAME)
    if not old_raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Không có phiên nào."
        )

    try:
        user, new_raw_token = await auth_service.rotate_refresh_token(
            session, old_raw_token, user_agent=request.headers.get("user-agent")
        )
    except auth_service.LoginError as exc:
        _clear_cookie(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail=exc.message
        ) from exc

    _set_cookie(response, new_raw_token)
    token, expires_in = create_access_token(user.id, user.role)
    return TokenOut(access_token=token, expires_in=expires_in, user=_user_out(user))


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(request: Request, response: Response, session: DbSession) -> None:
    raw = request.cookies.get(COOKIE_NAME)
    if raw:
        await auth_service.revoke(session, raw)
    _clear_cookie(response)


@router.get("/me", response_model=UserOut)
async def get_me(user: CurrentUser) -> UserOut:
    return _user_out(user)


@router.post("/change-password", response_model=UserOut)
async def change_password(
    payload: ChangePasswordIn,
    user: CurrentUser,
    request: Request,
    response: Response,
    session: DbSession,
) -> UserOut:
    if not verify_password(payload.old_password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Mật khẩu cũ không đúng."
        )
    if payload.old_password == payload.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mật khẩu mới phải khác mật khẩu cũ.",
        )
    if payload.new_password.strip().lower() == user.username:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mật khẩu không được trùng tên đăng nhập.",
        )

    user.password_hash = hash_password(payload.new_password)
    user.must_change_password = False
    session.add(user)
    await session.commit()
    await session.refresh(user)

    # Đổi mật khẩu → mọi phiên cũ trên thiết bị khác đều phải đăng nhập lại.
    await auth_service.revoke_all(session, user.id)

    # …nhưng CHÍNH thiết bị đang thao tác thì không. revoke_all() vừa thu cả
    # refresh token trong cookie hiện tại; nếu để nguyên, lần tải lại trang kế
    # tiếp sẽ gửi token đã bị thu hồi, bị bộ dò-đánh-cắp của
    # auth_service.rotate_refresh_token() coi là kẻ trộm và ném ra thông báo doạ
    # người. Cấp ngay một phiên mới cho thiết bị này để tránh chuyện đó.
    raw = await auth_service.issue_refresh_token(
        session, user.id, user_agent=request.headers.get("user-agent")
    )
    _set_cookie(response, raw)
    return _user_out(user)
