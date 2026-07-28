"""Tạo và quản lý tài khoản. Chỉ quản trị viên gọi được (trừ bootstrap)."""

import logging
import secrets
import string
import uuid

from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import bam_mat_khau
from app.models.audit import AuditLog
from app.models.user import ROLE_ADMIN, ROLE_USER, User
from app.settings import settings

log = logging.getLogger("astra.user")

# Bỏ các ký tự dễ nhìn nhầm (0/O, 1/l/I) vì mật khẩu tạm sẽ được đọc/gõ tay.
_BANG_CHU = "".join(
    c for c in string.ascii_letters + string.digits if c not in "0O1lI"
)


def sinh_mat_khau_tam(do_dai: int = 14) -> str:
    return "".join(secrets.choice(_BANG_CHU) for _ in range(do_dai))


class LoiNghiepVu(Exception):
    def __init__(self, thong_diep: str) -> None:
        super().__init__(thong_diep)
        self.thong_diep = thong_diep


async def tao_user(
    session: AsyncSession,
    *,
    username: str,
    mat_khau: str | None = None,
    display_name: str | None = None,
    role: str = ROLE_USER,
    nguoi_tao_id: uuid.UUID | None = None,
) -> tuple[User, str]:
    """Tạo tài khoản mới. Trả về (user, mật khẩu thô để đưa cho người dùng)."""
    username = username.strip().lower()
    if not username:
        raise LoiNghiepVu("Tên đăng nhập không được để trống.")
    if len(username) > 64:
        raise LoiNghiepVu("Tên đăng nhập tối đa 64 ký tự.")
    if role not in (ROLE_ADMIN, ROLE_USER):
        raise LoiNghiepVu("Vai trò không hợp lệ.")

    mat_khau_tho = mat_khau or sinh_mat_khau_tam()

    user = User(
        username=username,
        password_hash=bam_mat_khau(mat_khau_tho),
        role=role,
        display_name=display_name,
        must_change_password=True,
        created_by_id=nguoi_tao_id,
    )
    session.add(user)
    try:
        await session.flush()
    except Exception as exc:  # trùng username (unique index)
        await session.rollback()
        raise LoiNghiepVu(f"Tên đăng nhập “{username}” đã tồn tại.") from exc

    session.add(
        AuditLog(
            actor_id=nguoi_tao_id,
            action="tao_user",
            target_user_id=user.id,
            meta={"username": username, "role": role},
        )
    )
    await session.commit()
    await session.refresh(user)
    return user, mat_khau_tho


async def dat_lai_mat_khau(
    session: AsyncSession, user: User, nguoi_thao_tac_id: uuid.UUID | None = None
) -> str:
    mat_khau_tho = sinh_mat_khau_tam()
    user.password_hash = bam_mat_khau(mat_khau_tho)
    user.must_change_password = True
    user.failed_login_count = 0
    user.locked_until = None
    session.add(user)
    session.add(
        AuditLog(
            actor_id=nguoi_thao_tac_id,
            action="reset_mat_khau",
            target_user_id=user.id,
            meta={"username": user.username},
        )
    )
    await session.commit()
    return mat_khau_tho


async def bootstrap_admin(session: AsyncSession) -> None:
    """Tạo admin đầu tiên lúc khởi động, nếu chưa có.

    Dùng INSERT ... ON CONFLICT DO NOTHING nên an toàn khi FastAPI Cloud khởi
    động nhiều replica cùng lúc, và KHÔNG BAO GIỜ ghi đè mật khẩu của admin đã
    tồn tại. Sau lần deploy đầu tiên nên xoá biến BOOTSTRAP_ADMIN_PASSWORD.
    """
    username = settings.BOOTSTRAP_ADMIN_USERNAME.strip().lower()
    mat_khau = settings.BOOTSTRAP_ADMIN_PASSWORD
    if not username or not mat_khau:
        return

    stmt = (
        pg_insert(User.__table__)
        .values(
            id=uuid.uuid4(),
            username=username,
            password_hash=bam_mat_khau(mat_khau),
            role=ROLE_ADMIN,
            is_active=True,
            # Admin bootstrap không bị ép đổi mật khẩu — mật khẩu này do chính
            # người vận hành đặt qua biến môi trường.
            must_change_password=False,
            failed_login_count=0,
        )
        .on_conflict_do_nothing(index_elements=["username"])
    )
    ket_qua = await session.execute(stmt)
    await session.commit()
    if ket_qua.rowcount:
        log.info("Đã tạo admin bootstrap: %s", username)
    else:
        log.info("Admin “%s” đã tồn tại — không đụng tới.", username)
