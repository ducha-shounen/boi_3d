"""Thêm messages.display_text

`content` phải giữ nguyên chuỗi đã gửi cho model để replay khớp từng byte
(giữ prefix cache). `display_text` là bản dành cho người đọc khi hai thứ khác
nhau — cụ thể là pha chat, nơi `content` là template đã bọc quanh câu hỏi.

Revision ID: 0002_display_text
Revises: 0001_khoi_tao
Create Date: 2026-07-25

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002_display_text"
down_revision: str | Sequence[str] | None = "0001_khoi_tao"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Cột nullable → an toàn với rollout dần của FastAPI Cloud (code cũ và mới
    # chạy song song trong lúc triển khai).
    op.add_column("messages", sa.Column("display_text", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("messages", "display_text")
