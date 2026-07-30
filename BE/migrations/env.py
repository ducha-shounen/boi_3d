"""Cấu hình Alembic.

URL suy ra từ `settings.database_url_sync` chứ không lấy từ alembic.ini, nên
không bao giờ có chuyện app chạy DB này còn migration chạy DB khác.
"""

from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool, text
from sqlmodel import SQLModel

# Import để mọi bảng được đăng ký vào SQLModel.metadata trước khi autogenerate.
import app.models  # noqa: F401
from app.settings import settings

config = context.config
config.set_main_option("sqlalchemy.url", settings.database_url_sync)

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = SQLModel.metadata


def run_migrations_offline() -> None:
    context.configure(
        url=settings.database_url_sync,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


# Khoá tư vấn của Postgres, dùng cho việc chạy migration. Con số chỉ cần là
# một hằng số bất kỳ mà cả hệ thống thống nhất — không đụng tới dữ liệu nào.
MIGRATION_LOCK_ID = 8_274_193_055_471_002


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        # Khoá TRƯỚC khi làm bất cứ việc gì: nhiều replica cùng boot sẽ cùng
        # gọi `upgrade head`. pg_advisory_lock CHẶN (không trả false) nên replica
        # đến sau chỉ đứng đợi. Khoá gắn với session nên tiến trình chết giữa
        # chừng thì Postgres tự nhả.
        connection.execute(text("SELECT pg_advisory_lock(:lock_id)"), {"lock_id": MIGRATION_LOCK_ID})
        # commit() KHÔNG thừa: SQLAlchemy 2.0 tự mở transaction ở câu lệnh đầu,
        # để nguyên thì Alembic chạy lồng trong đó và bị ROLLBACK lúc đóng
        # connection — log vẫn in "Running upgrade…" nhưng DB trống trơn. Khoá
        # tư vấn gắn với session nên commit không nhả nó.
        connection.commit()
        try:
            context.configure(
                connection=connection,
                target_metadata=target_metadata,
                compare_type=True,
            )
            with context.begin_transaction():
                context.run_migrations()
        finally:
            connection.execute(
                text("SELECT pg_advisory_unlock(:lock_id)"), {"lock_id": MIGRATION_LOCK_ID}
            )
            connection.commit()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
