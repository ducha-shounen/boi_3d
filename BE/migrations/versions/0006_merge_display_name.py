"""Gộp display_name về một chỗ duy nhất: users.display_name

Trước đây tên hiển thị nằm ở cả `users` lẫn `profiles`. Trang hồ sơ ghi vào
`profiles`, còn JWT/NavBar/quản trị đọc `users` — đổi tên xong thanh điều hướng
vẫn hiện tên cũ.

⚠️ MẤT DỮ LIỆU MỘT CHIỀU: bước này DROP profiles.display_name sau khi chép sang
users. downgrade() chỉ dựng lại cột rỗng, không phục hồi được giá trị cũ. Với
AUTO_MIGRATE=true nó chạy ngay lúc backend khởi động, không có bước xác nhận —
backup DB trước khi deploy.

Revision ID: 0006_ten_hien_thi
Revises: 0005_avatar
Create Date: 2026-08-03

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0006_ten_hien_thi"
down_revision: str | Sequence[str] | None = "0005_avatar"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Tên người dùng tự gõ (profiles) thắng tên do admin đặt lúc tạo tài khoản (users).
    op.execute(
        """
        UPDATE users u
           SET display_name = p.display_name
          FROM profiles p
         WHERE p.user_id = u.id
           AND p.display_name IS NOT NULL
           AND btrim(p.display_name) <> ''
        """
    )
    op.drop_column("profiles", "display_name")


def downgrade() -> None:
    op.add_column("profiles", sa.Column("display_name", sa.String(length=120), nullable=True))
