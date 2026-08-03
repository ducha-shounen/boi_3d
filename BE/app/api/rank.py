"""Bảng xếp hạng theo tháng — mở cho mọi người dùng đã đăng nhập.

Chỉ lộ tên hiển thị và con số đếm. Câu hỏi, tiêu đề và nội dung bài đọc không
nằm trong bất kỳ truy vấn nào ở đây (xem app/services/analytics.py).
"""

from typing import Any

from fastapi import APIRouter, Query

from app.core.deps import ActiveUser, DbSession
from app.services import analytics

router = APIRouter(prefix="/rank", tags=["rank"])

_MONTH_PATTERN = r"^\d{4}-(0[1-9]|1[0-2])$"
# default=None chứ không phải chuỗi rỗng: pydantic vẫn soi pattern trên chuỗi rỗng.
_MonthQuery = Query(default=None, pattern=_MONTH_PATTERN, description="YYYY-MM, bỏ trống = tháng này")


@router.get("/months")
async def list_months(_: ActiveUser, session: DbSession) -> dict[str, Any]:
    return {"months": await analytics.months_with_data(session)}


@router.get("/users")
async def rank_users(
    user: ActiveUser,
    session: DbSession,
    month: str | None = _MonthQuery,
    limit: int = Query(default=20, ge=1, le=100),
) -> dict[str, Any]:
    month = month or analytics.current_month_vn()
    start, end = analytics.month_bounds_vn(month)
    rows = await analytics.top_users(session, start=start, end=end, limit=limit)
    return {
        "month": month,
        "total_readings": sum(r["readings"] for r in rows),
        "items": [
            {
                "rank": i,
                "user_id": str(r["user_id"]),
                "display_name": r["display_name"],
                "readings": r["readings"],
                "is_me": r["user_id"] == user.id,
                "avatar_version": r["avatar_version"],
                "has_avatar": r["has_avatar"],
            }
            for i, r in enumerate(rows, start=1)
        ],
    }


@router.get("/cards")
async def rank_cards(
    _: ActiveUser,
    session: DbSession,
    month: str | None = _MonthQuery,
    limit: int = Query(default=20, ge=1, le=100),
) -> dict[str, Any]:
    month = month or analytics.current_month_vn()
    start, end = analytics.month_bounds_vn(month)
    rows = await analytics.top_cards(session, start=start, end=end, limit=limit)
    return {
        "month": month,
        "total_cards": sum(r["count"] for r in rows),
        "items": [{"rank": i, **r} for i, r in enumerate(rows, start=1)],
    }
