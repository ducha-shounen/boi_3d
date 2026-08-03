"""Ảnh đại diện: bảng user_avatars + users.avatar_version, users.has_avatar

Blob base64 nằm ở bảng riêng vì get_current_user nạp cả hàng `users` ở MỌI
request — một cột TEXT vài chục KB ở đó là vài chục KB mỗi request.

Revision ID: 0005_avatar
Revises: 0004_english_ids
Create Date: 2026-08-03

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0005_avatar"
down_revision: str | Sequence[str] | None = "0004_english_ids"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # server_default giữ lại vĩnh viễn, không chỉ để migrate: bootstrap_admin
    # dùng pg_insert(...).values(...) liệt kê cột tường minh nên không đi qua
    # default của Python.
    op.add_column(
        "users",
        sa.Column("avatar_version", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "users",
        sa.Column("has_avatar", sa.Boolean(), nullable=False, server_default=sa.false()),
    )

    op.create_table(
        "user_avatars",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("data_url", sa.Text(), nullable=False),
        sa.Column("mime", sa.String(length=32), nullable=False),
        sa.Column("byte_size", sa.Integer(), nullable=False),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("user_id"),
    )


def downgrade() -> None:
    op.drop_table("user_avatars")
    op.drop_column("users", "has_avatar")
    op.drop_column("users", "avatar_version")
