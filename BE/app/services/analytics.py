"""Tổng hợp số liệu cho bảng điều khiển quản trị và bảng xếp hạng.

Mọi phép gộp đều làm BẰNG SQL, không kéo bảng về Python — số lượt chỉ có tăng
theo thời gian còn dashboard thì được mở liên tục.

Mốc ngày/tháng đều theo giờ Việt Nam (dùng chung TZ_VN với hạn mức bốc bài) để
"hôm nay" trên biểu đồ khớp với "hôm nay" của hạn mức.
"""

from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Any

from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.reading import Reading
from app.models.user import User
from app.services.quota import TZ_VN
from app.tarot.deck import get_deck

# Đơn giá deepseek-v4-flash, USD trên 1 triệu token. Một chỗ duy nhất cho cả
# con số tổng lẫn con số theo ngày, để hai biểu đồ không bao giờ lệch nhau.
PRICE_HIT, PRICE_MISS, PRICE_OUT = 0.0028, 0.14, 0.28

_TZ_SQL = "Asia/Ho_Chi_Minh"


def estimate_cost_usd(cache_hit: int, cache_miss: int, output: int) -> float:
    return (cache_hit * PRICE_HIT + cache_miss * PRICE_MISS + output * PRICE_OUT) / 1_000_000


def cache_hit_rate(cache_hit: int, cache_miss: int) -> float:
    total = cache_hit + cache_miss
    return round(100 * cache_hit / total, 1) if total else 0.0


def current_month_vn() -> str:
    return datetime.now(TZ_VN).strftime("%Y-%m")


def month_bounds_vn(month: str) -> tuple[datetime, datetime]:
    """'2026-08' → [00:00 01/08, 00:00 01/09) giờ VN, quy về UTC.

    Luôn dùng nửa mở, không BETWEEN: lượt lúc 00:00:00 ngày đầu tháng sau thuộc
    về tháng sau.
    """
    year, mon = int(month[:4]), int(month[5:7])
    start_vn = datetime(year, mon, 1, tzinfo=TZ_VN)
    end_vn = datetime(year + (mon == 12), (mon % 12) + 1, 1, tzinfo=TZ_VN)
    return start_vn.astimezone(UTC), end_vn.astimezone(UTC)


def vn_day_list(days: int) -> list[date]:
    """`days` ngày lịch VN gần nhất, cũ → mới, kết thúc ở hôm nay."""
    today = datetime.now(TZ_VN).date()
    return [today - timedelta(days=i) for i in range(days - 1, -1, -1)]


def _day_start_utc(day: date) -> datetime:
    return datetime(day.year, day.month, day.day, tzinfo=TZ_VN).astimezone(UTC)


@dataclass(frozen=True)
class DailyPoint:
    day: date
    readings: int
    active_users: int
    cache_hit: int
    cache_miss: int
    output: int


async def daily_series(session: AsyncSession, *, days: int) -> list[DailyPoint]:
    """Số liệu từng ngày trong `days` ngày gần nhất, đã vá các ngày không có lượt nào."""
    calendar = vn_day_list(days)
    rows = (
        await session.execute(
            text(
                f"""
                SELECT (r.created_at AT TIME ZONE '{_TZ_SQL}')::date AS day,
                       count(*) AS readings,
                       count(DISTINCT r.user_id) AS active_users,
                       coalesce(sum((r.token_usage->>'prompt_cache_hit_tokens')::bigint), 0) AS cache_hit,
                       coalesce(sum((r.token_usage->>'prompt_cache_miss_tokens')::bigint), 0) AS cache_miss,
                       coalesce(sum((r.token_usage->>'completion_tokens')::bigint), 0) AS output
                  FROM readings r
                 WHERE r.created_at >= :start
                 GROUP BY 1
                """
            ),
            {"start": _day_start_utc(calendar[0])},
        )
    ).all()

    by_day = {r.day: r for r in rows}
    return [
        DailyPoint(
            day=d,
            readings=int(by_day[d].readings) if d in by_day else 0,
            active_users=int(by_day[d].active_users) if d in by_day else 0,
            cache_hit=int(by_day[d].cache_hit) if d in by_day else 0,
            cache_miss=int(by_day[d].cache_miss) if d in by_day else 0,
            output=int(by_day[d].output) if d in by_day else 0,
        )
        for d in calendar
    ]


async def overall_totals(session: AsyncSession) -> dict[str, int]:
    row = (
        await session.execute(
            text(
                """
                SELECT count(*) AS total_readings,
                       coalesce(sum((token_usage->>'prompt_cache_hit_tokens')::bigint), 0) AS cache_hit,
                       coalesce(sum((token_usage->>'prompt_cache_miss_tokens')::bigint), 0) AS cache_miss,
                       coalesce(sum((token_usage->>'completion_tokens')::bigint), 0) AS output
                  FROM readings
                """
            )
        )
    ).one()
    total_users = (
        await session.execute(select(func.count()).select_from(User))
    ).scalar_one()
    return {
        "total_readings": int(row.total_readings),
        "total_users": int(total_users),
        "cache_hit": int(row.cache_hit),
        "cache_miss": int(row.cache_miss),
        "output": int(row.output),
    }


async def readings_by_intent(
    session: AsyncSession, *, start: datetime | None = None, end: datetime | None = None
) -> dict[str, int]:
    stmt = select(Reading.intent, func.count()).where(Reading.intent.is_not(None))
    if start is not None:
        stmt = stmt.where(Reading.created_at >= start)
    if end is not None:
        stmt = stmt.where(Reading.created_at < end)
    rows = (await session.execute(stmt.group_by(Reading.intent))).all()
    return {intent: int(n) for intent, n in rows if intent}


async def top_cards(
    session: AsyncSession,
    *,
    start: datetime | None = None,
    end: datetime | None = None,
    limit: int = 20,
) -> list[dict[str, Any]]:
    """Lá hay ra nhất, đếm thẳng trên readings.cards.

    Dùng sa.text() thay vì API table-valued của SQLAlchemy: câu lệnh hoàn toàn
    tĩnh, chỉ tham số hoá ba giá trị, nên không có gì để ghép động.
    """
    where = ["TRUE"]
    params: dict[str, Any] = {"limit": limit}
    if start is not None:
        where.append("r.created_at >= :start")
        params["start"] = start
    if end is not None:
        where.append("r.created_at < :end")
        params["end"] = end

    rows = (
        await session.execute(
            text(
                f"""
                SELECT c->>'card_id' AS card_id,
                       count(*) AS n,
                       count(*) FILTER (WHERE c->>'orientation' = 'upright') AS upright,
                       count(*) FILTER (WHERE c->>'orientation' = 'reversed') AS reversed
                  FROM readings r
                  CROSS JOIN LATERAL jsonb_array_elements(r.cards) AS c
                 WHERE {" AND ".join(where)}
                 GROUP BY 1
                 ORDER BY n DESC, card_id
                 LIMIT :limit
                """
            ),
            params,
        )
    ).all()

    deck = get_deck()
    return [
        {
            "card_id": r.card_id,
            "name": (deck.get(r.card_id) or {}).get("name", r.card_id),
            "count": int(r.n),
            "upright": int(r.upright),
            "reversed": int(r.reversed),
        }
        for r in rows
        if r.card_id
    ]


async def top_users(
    session: AsyncSession, *, start: datetime, end: datetime, limit: int = 20
) -> list[dict[str, Any]]:
    """Xếp hạng người dùng theo số lượt trong khoảng thời gian.

    Truy vấn cố ý chỉ chạm tới tên và con số đếm — câu hỏi và nội dung bài đọc
    không nằm trong SELECT nên không có đường nào lọt ra bảng xếp hạng.
    """
    rows = (
        await session.execute(
            text(
                """
                SELECT r.user_id,
                       coalesce(nullif(btrim(u.display_name), ''), u.username) AS display_name,
                       u.avatar_version,
                       u.has_avatar,
                       count(*) AS n
                  FROM readings r
                  JOIN users u ON u.id = r.user_id
                 WHERE r.created_at >= :start AND r.created_at < :end
                 GROUP BY r.user_id, u.display_name, u.username, u.avatar_version, u.has_avatar
                 ORDER BY n DESC, display_name
                 LIMIT :limit
                """
            ),
            {"start": start, "end": end, "limit": limit},
        )
    ).all()

    return [
        {
            "user_id": r.user_id,
            "display_name": r.display_name,
            "readings": int(r.n),
            "avatar_version": int(r.avatar_version),
            "has_avatar": bool(r.has_avatar),
        }
        for r in rows
    ]


async def months_with_data(session: AsyncSession, *, limit: int = 36) -> list[dict[str, Any]]:
    """Các tháng đã có lượt bói, mới → cũ. Dùng để dựng ô chọn tháng."""
    rows = (
        await session.execute(
            text(
                f"""
                SELECT to_char(created_at AT TIME ZONE '{_TZ_SQL}', 'YYYY-MM') AS month,
                       count(*) AS n
                  FROM readings
                 GROUP BY 1
                 ORDER BY 1 DESC
                 LIMIT :limit
                """
            ),
            {"limit": limit},
        )
    ).all()
    return [{"month": r.month, "readings": int(r.n)} for r in rows]
