"""Dẫn hạt giống từ "entropy nghi lễ".

Nguyên liệu gồm ba nhóm:
  • của người hỏi — câu hỏi trong lòng, đường di chuột lúc xáa bài, nonce client
  • của thời khắc — mốc thời gian client và server
  • của server    — nonce ngẫu nhiên bằng `secrets`

Nhóm thứ ba là quan trọng nhất về mặt an toàn: không có nó thì client có thể
thử đi thử lại để ép result lá mình muốn. Cả server_nonce và server_ts_ns đều được
LƯU LẠI, nên phép dẫn vẫn tái lập được y hệt về sau.
"""

import hashlib
import json
import secrets
import time
import uuid
from typing import Any

from app.settings import settings

# Giới hạn để một payload cố tình phình to không làm nghẽn server.
MAX_POINTS = 512


def normalize_points(points: Any) -> list[list[int]]:
    """Ép đường di chuột về dạng [[x, y, t], ...] gọn và an toàn."""
    if not isinstance(points, list):
        return []
    result: list[list[int]] = []
    for p in points[:MAX_POINTS]:
        if not isinstance(p, (list, tuple)) or len(p) < 3:
            continue
        try:
            result.append([int(p[0]), int(p[1]), int(p[2])])
        except (TypeError, ValueError):
            continue
    return result


def canonical_json(data: dict[str, Any]) -> str:
    """JSON tất định: khoá đã sắp xếp, không khoảng trắng thừa, giữ UTF-8."""
    return json.dumps(data, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def derive_seed(
    *,
    question: str,
    points: Any,
    client_nonce: str,
    client_ts: int | None,
    user_id: uuid.UUID,
) -> tuple[str, dict[str, Any]]:
    """Trả về (seed_hex, nguyên liệu đã lưu để tái lập)."""
    material: dict[str, Any] = {
        "question": question,
        "points": normalize_points(points),
        "client_nonce": str(client_nonce)[:128],
        "client_ts": int(client_ts) if client_ts is not None else None,
        "server_nonce": secrets.token_hex(16),
        "server_ts_ns": time.time_ns(),
        "user_id": str(user_id),
    }
    seed_hex = compute_seed(material)
    return seed_hex, material


def compute_seed(material: dict[str, Any]) -> str:
    """Dẫn seed từ nguyên liệu đã lưu — dùng cả lúc bốc và lúc kiểm chứng lại."""
    blob = canonical_json(material).encode("utf-8")
    return hashlib.blake2b(
        blob, key=settings.entropy_pepper_bytes, digest_size=32
    ).hexdigest()


def describe_source(material: dict[str, Any]) -> str:
    """Nhãn ngắn cho biết entropy đến từ đâu — hiện lên UI cho vui."""
    point_count = len(material.get("points") or [])
    if point_count >= 8:
        return "gesture"  # có đường di chuột thật
    return "system"  # thiết bị cảm ứng / người dùng ngồi im → dựa vào nonce
