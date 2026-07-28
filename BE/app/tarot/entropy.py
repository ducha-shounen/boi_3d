"""Dẫn hạt giống từ "entropy nghi lễ".

Nguyên liệu gồm ba nhóm:
  • của người hỏi — câu hỏi trong lòng, đường di chuột lúc xáa bài, nonce client
  • của thời khắc — mốc thời gian client và server
  • của server    — nonce ngẫu nhiên bằng `secrets`

Nhóm thứ ba là quan trọng nhất về mặt an toàn: không có nó thì client có thể
thử đi thử lại để ép ra lá mình muốn. Cả server_nonce và server_ts_ns đều được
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
SO_DIEM_TOI_DA = 512


def chuan_hoa_diem(points: Any) -> list[list[int]]:
    """Ép đường di chuột về dạng [[x, y, t], ...] gọn và an toàn."""
    if not isinstance(points, list):
        return []
    ra: list[list[int]] = []
    for p in points[:SO_DIEM_TOI_DA]:
        if not isinstance(p, (list, tuple)) or len(p) < 3:
            continue
        try:
            ra.append([int(p[0]), int(p[1]), int(p[2])])
        except (TypeError, ValueError):
            continue
    return ra


def json_chuan(du_lieu: dict[str, Any]) -> str:
    """JSON tất định: khoá đã sắp xếp, không khoảng trắng thừa, giữ UTF-8."""
    return json.dumps(du_lieu, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def dan_hat_giong(
    *,
    question: str,
    points: Any,
    client_nonce: str,
    client_ts: int | None,
    user_id: uuid.UUID,
) -> tuple[str, dict[str, Any]]:
    """Trả về (seed_hex, nguyên liệu đã lưu để tái lập)."""
    nguyen_lieu: dict[str, Any] = {
        "question": question,
        "points": chuan_hoa_diem(points),
        "client_nonce": str(client_nonce)[:128],
        "client_ts": int(client_ts) if client_ts is not None else None,
        "server_nonce": secrets.token_hex(16),
        "server_ts_ns": time.time_ns(),
        "user_id": str(user_id),
    }
    seed_hex = tinh_seed(nguyen_lieu)
    return seed_hex, nguyen_lieu


def tinh_seed(nguyen_lieu: dict[str, Any]) -> str:
    """Dẫn seed từ nguyên liệu đã lưu — dùng cả lúc bốc và lúc kiểm chứng lại."""
    blob = json_chuan(nguyen_lieu).encode("utf-8")
    return hashlib.blake2b(
        blob, key=settings.entropy_pepper_bytes, digest_size=32
    ).hexdigest()


def mo_ta_nguon(nguyen_lieu: dict[str, Any]) -> str:
    """Nhãn ngắn cho biết entropy đến từ đâu — hiện lên UI cho vui."""
    so_diem = len(nguyen_lieu.get("points") or [])
    if so_diem >= 8:
        return "cu-chi"  # có đường di chuột thật
    return "he-thong"  # thiết bị cảm ứng / người dùng ngồi im → dựa vào nonce
