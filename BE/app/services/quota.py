"""Giới hạn số lượt bốc bài mỗi ngày cho từng người dùng.

Tính theo NGÀY LỊCH giờ Việt Nam (reset lúc 00:00), không phải cửa sổ trượt
24 giờ. Khác biệt này quan trọng với người dùng: bốc hết hạn mức lúc 23h thì
sáng hôm sau đã được bốc tiếp, đúng như câu "mai quay lại nhé".

Không cần Redis — đếm thẳng trên bảng `readings`, nên hoạt động xuyên nhiều
replica của FastAPI Cloud.
"""

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.reading import Reading
from app.models.user import User
from app.settings import settings

TZ_VN = ZoneInfo("Asia/Ho_Chi_Minh")


@dataclass(frozen=True)
class HanMuc:
    da_dung: int
    gioi_han: int
    con_lai: int
    reset_luc: datetime  # thời điểm hạn mức làm mới, theo UTC
    het_han_muc: bool
    # True nếu đang dùng mặc định hệ thống, False nếu admin đã đặt riêng.
    theo_mac_dinh: bool

    @property
    def giay_toi_khi_reset(self) -> int:
        return max(0, int((self.reset_luc - datetime.now(UTC)).total_seconds()))


def gioi_han_cua(user: User) -> int:
    """Hạn mức áp dụng cho một người: riêng nếu có, không thì lấy mặc định."""
    if user.daily_limit is None:
        return settings.MAX_READINGS_PER_DAY
    return max(0, user.daily_limit)


def _dau_ngay_vn() -> tuple[datetime, datetime]:
    """Trả (mốc 00:00 hôm nay, mốc 00:00 ngày mai) — đều quy về UTC."""
    bay_gio_vn = datetime.now(TZ_VN)
    dau_ngay = bay_gio_vn.replace(hour=0, minute=0, second=0, microsecond=0)
    return dau_ngay.astimezone(UTC), (dau_ngay + timedelta(days=1)).astimezone(UTC)


async def lay_han_muc(session: AsyncSession, user: User) -> HanMuc:
    tu, den = _dau_ngay_vn()
    da_dung = (
        await session.execute(
            select(func.count())
            .select_from(Reading)
            .where(Reading.user_id == user.id, Reading.created_at >= tu)
        )
    ).scalar_one() or 0

    gioi_han = gioi_han_cua(user)
    return HanMuc(
        da_dung=da_dung,
        gioi_han=gioi_han,
        con_lai=max(0, gioi_han - da_dung),
        reset_luc=den,
        het_han_muc=da_dung >= gioi_han,
        theo_mac_dinh=user.daily_limit is None,
    )


def thong_diep_het_han_muc(hm: HanMuc) -> str:
    """Lời nhắn khi hết lượt — giữ đúng giọng của app, không cộc lốc."""
    if hm.gioi_han == 0:
        return (
            "Tài khoản của bạn hiện chưa được mở quyền bốc bài. "
            "Hãy liên hệ người quản lý hệ thống nhé."
        )

    gio_vn = hm.reset_luc.astimezone(TZ_VN)
    con = hm.giay_toi_khi_reset
    if con < 3600:
        khi_nao = f"khoảng {max(1, con // 60)} phút nữa"
    elif con < 6 * 3600:
        khi_nao = f"khoảng {con // 3600} giờ nữa"
    else:
        khi_nao = f"{gio_vn:%H:%M} ngày mai"

    return (
        f"Hôm nay bạn đã xem {hm.gioi_han} lượt rồi. "
        "Bài đọc cần thời gian để lắng xuống mới thành câu trả lời — "
        f"hạn mức sẽ làm mới lúc {khi_nao}."
    )


def headers(hm: HanMuc) -> dict[str, str]:
    """Header chuẩn để client tự biết mình còn bao nhiêu lượt."""
    return {
        "X-RateLimit-Limit": str(hm.gioi_han),
        "X-RateLimit-Remaining": str(hm.con_lai),
        "X-RateLimit-Reset": str(int(hm.reset_luc.timestamp())),
    }
