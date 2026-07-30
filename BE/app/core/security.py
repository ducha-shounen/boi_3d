"""Băm mật khẩu, ký JWT, sinh refresh token.

Không chứa logic nghiệp vụ và không đụng tới DB — chỉ là các hàm thuần.
"""

import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt
from pwdlib import PasswordHash

from app.settings import settings

# Argon2 theo khuyến nghị hiện hành của pwdlib.
_hasher = PasswordHash.recommended()


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, bam: str) -> bool:
    try:
        return _hasher.verify(password, bam)
    except Exception:  # noqa: BLE001 — hash hỏng/định dạng lạ đều coi như sai
        return False


def create_access_token(user_id: uuid.UUID, role: str) -> tuple[str, int]:
    """Trả về (token, số giây còn hiệu lực)."""
    song = timedelta(minutes=settings.ACCESS_TOKEN_MINUTES)
    now = datetime.now(UTC)
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "role": role,
        "iat": int(now.timestamp()),
        "exp": int((now + song).timestamp()),
        "typ": "access",
    }
    token = jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)
    return token, int(song.total_seconds())


def decode_access_token(token: str) -> dict[str, Any] | None:
    """Giải mã và kiểm chữ ký. Trả None nếu token hỏng hoặc hết hạn."""
    try:
        payload = jwt.decode(
            token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM]
        )
    except jwt.PyJWTError:
        return None
    if payload.get("typ") != "access":
        return None
    return payload


def generate_refresh_token() -> tuple[str, str]:
    """Trả về (token gốc để gửi vào cookie, sha256 để lưu DB).

    Token gốc KHÔNG BAO GIỜ được lưu xuống DB — nếu DB rò rỉ thì kẻ tấn công
    cũng không mạo danh được ai.
    """
    raw = secrets.token_urlsafe(32)
    return raw, hash_refresh_token(raw)


def hash_refresh_token(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()
