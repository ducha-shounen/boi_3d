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
class QuotaStatus:
    used: int
    limit: int
    remaining: int
    reset_at: datetime  # thời điểm hạn mức làm mới, theo UTC
    exhausted: bool
    # True nếu đang dùng mặc định hệ thống, False nếu admin đã đặt riêng.
    is_default: bool

    @property
    def seconds_until_reset(self) -> int:
        return max(0, int((self.reset_at - datetime.now(UTC)).total_seconds()))


def limit_for(user: User) -> int:
    """Hạn mức áp dụng cho một người: riêng nếu có, không thì lấy mặc định."""
    if user.daily_limit is None:
        return settings.MAX_READINGS_PER_DAY
    return max(0, user.daily_limit)


def _start_of_day_vn() -> tuple[datetime, datetime]:
    """Trả (mốc 00:00 hôm nay, mốc 00:00 ngày mai) — đều quy về UTC."""
    now_vn = datetime.now(TZ_VN)
    start_of_day = now_vn.replace(hour=0, minute=0, second=0, microsecond=0)
    return start_of_day.astimezone(UTC), (start_of_day + timedelta(days=1)).astimezone(UTC)


async def get_quota_status(session: AsyncSession, user: User) -> QuotaStatus:
    start, end = _start_of_day_vn()
    used = (
        await session.execute(
            select(func.count())
            .select_from(Reading)
            .where(Reading.user_id == user.id, Reading.created_at >= start)
        )
    ).scalar_one() or 0

    limit = limit_for(user)
    return QuotaStatus(
        used=used,
        limit=limit,
        remaining=max(0, limit - used),
        reset_at=end,
        exhausted=used >= limit,
        is_default=user.daily_limit is None,
    )


def quota_exhausted_message(quota: QuotaStatus) -> str:
    """Lời nhắn khi hết lượt — giữ đúng giọng của app, không cộc lốc."""
    if quota.limit == 0:
        return (
            "Tài khoản của bạn hiện chưa được mở quyền bốc bài. "
            "Hãy liên hệ người quản lý hệ thống nhé."
        )

    reset_local_time = quota.reset_at.astimezone(TZ_VN)
    seconds_left = quota.seconds_until_reset
    if seconds_left < 3600:
        when_text = f"khoảng {max(1, seconds_left // 60)} phút nữa"
    elif seconds_left < 6 * 3600:
        when_text = f"khoảng {seconds_left // 3600} giờ nữa"
    else:
        when_text = f"{reset_local_time:%H:%M} ngày mai"

    return (
        f"Hôm nay bạn đã xem {quota.limit} lượt rồi. "
        "Bài đọc cần thời gian để lắng xuống mới thành câu trả lời — "
        f"hạn mức sẽ làm mới lúc {when_text}."
    )


def headers(quota: QuotaStatus) -> dict[str, str]:
    """Header chuẩn để client tự biết mình còn bao nhiêu lượt."""
    return {
        "X-RateLimit-Limit": str(quota.limit),
        "X-RateLimit-Remaining": str(quota.remaining),
        "X-RateLimit-Reset": str(int(quota.reset_at.timestamp())),
    }
