"""Thêm users.daily_limit — hạn mức bốc bài riêng cho từng người

NULL nghĩa là dùng mặc định hệ thống (settings.MAX_READINGS_PER_DAY), nên các
tài khoản đang có không bị thay đổi hành vi sau khi nâng cấp.

Revision ID: 0003_han_muc
Revises: 0002_display_text
Create Date: 2026-07-27

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003_han_muc"
down_revision: str | Sequence[str] | None = "0002_display_text"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Cột nullable → an toàn với rollout dần: bản cũ chưa biết cột này vẫn chạy.
    op.add_column("users", sa.Column("daily_limit", sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "daily_limit")
