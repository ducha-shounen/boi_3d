"""Tạo và quản lý tài khoản. Chỉ quản trị viên gọi được (trừ bootstrap)."""

import logging
import secrets
import string
import uuid

from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_password
from app.models.audit import AuditLog
from app.models.user import ROLE_ADMIN, ROLE_USER, User
from app.settings import settings

log = logging.getLogger("astra.user")

# Bỏ các ký tự dễ nhìn nhầm (0/O, 1/l/I) vì mật khẩu tạm sẽ được đọc/gõ tay.
_PASSWORD_ALPHABET = "".join(
    c for c in string.ascii_letters + string.digits if c not in "0O1lI"
)


def generate_temp_password(length: int = 14) -> str:
    return "".join(secrets.choice(_PASSWORD_ALPHABET) for _ in range(length))


class BusinessError(Exception):
    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


async def create_user(
    session: AsyncSession,
    *,
    username: str,
    password: str | None = None,
    display_name: str | None = None,
    role: str = ROLE_USER,
    created_by_id: uuid.UUID | None = None,
) -> tuple[User, str]:
    """Tạo tài khoản mới. Trả về (user, mật khẩu thô để đưa cho người dùng)."""
    username = username.strip().lower()
    if not username:
        raise BusinessError("Tên đăng nhập không được để trống.")
    if len(username) > 64:
        raise BusinessError("Tên đăng nhập tối đa 64 ký tự.")
    if role not in (ROLE_ADMIN, ROLE_USER):
        raise BusinessError("Vai trò không hợp lệ.")

    raw_password = password or generate_temp_password()

    user = User(
        username=username,
        password_hash=hash_password(raw_password),
        role=role,
        display_name=display_name,
        must_change_password=True,
        created_by_id=created_by_id,
    )
    session.add(user)
    try:
        await session.flush()
    except Exception as exc:  # trùng username (unique index)
        await session.rollback()
        raise BusinessError(f"Tên đăng nhập “{username}” đã tồn tại.") from exc

    session.add(
        AuditLog(
            actor_id=created_by_id,
            action="create_user",
            target_user_id=user.id,
            meta={"username": username, "role": role},
        )
    )
    await session.commit()
    await session.refresh(user)
    return user, raw_password


async def reset_password(
    session: AsyncSession, user: User, actor_id: uuid.UUID | None = None
) -> str:
    raw_password = generate_temp_password()
    user.password_hash = hash_password(raw_password)
    user.must_change_password = True
    user.failed_login_count = 0
    user.locked_until = None
    session.add(user)
    session.add(
        AuditLog(
            actor_id=actor_id,
            action="reset_password",
            target_user_id=user.id,
            meta={"username": user.username},
        )
    )
    await session.commit()
    return raw_password


async def bootstrap_admin(session: AsyncSession) -> None:
    """Tạo admin đầu tiên lúc khởi động, nếu chưa có.

    Dùng INSERT ... ON CONFLICT DO NOTHING nên an toàn khi FastAPI Cloud khởi
    động nhiều replica cùng lúc, và KHÔNG BAO GIỜ ghi đè mật khẩu của admin đã
    tồn tại. Sau lần deploy đầu tiên nên xoá biến BOOTSTRAP_ADMIN_PASSWORD.
    """
    username = settings.BOOTSTRAP_ADMIN_USERNAME.strip().lower()
    password = settings.BOOTSTRAP_ADMIN_PASSWORD
    if not username or not password:
        return

    stmt = (
        pg_insert(User.__table__)
        .values(
            id=uuid.uuid4(),
            username=username,
            password_hash=hash_password(password),
            role=ROLE_ADMIN,
            is_active=True,
            # Admin bootstrap không bị ép đổi mật khẩu — mật khẩu này do chính
            # người vận hành đặt qua biến môi trường.
            must_change_password=False,
            failed_login_count=0,
        )
        .on_conflict_do_nothing(index_elements=["username"])
    )
    result = await session.execute(stmt)
    await session.commit()
    if result.rowcount:
        log.info("Đã tạo admin bootstrap: %s", username)
    else:
        log.info("Admin “%s” đã tồn tại — không đụng tới.", username)
