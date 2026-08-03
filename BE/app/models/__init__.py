"""Gom mọi bảng vào một chỗ.

Alembic autogenerate chỉ thấy bảng nào đã được import — nên mọi model MỚI đều
phải được thêm vào đây, nếu không migration sẽ lặng lẽ bỏ sót.
"""

from app.models.audit import AuditLog
from app.models.auth import RefreshToken
from app.models.avatar import UserAvatar
from app.models.memory import UserMemory
from app.models.message import Message
from app.models.profile import Profile
from app.models.reading import Reading
from app.models.user import User

__all__ = [
    "AuditLog",
    "Message",
    "Profile",
    "Reading",
    "RefreshToken",
    "User",
    "UserAvatar",
    "UserMemory",
]
