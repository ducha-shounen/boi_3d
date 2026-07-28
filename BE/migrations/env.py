"""Cấu hình Alembic.

Dùng DATABASE_URL_SYNC (driver psycopg, đồng bộ) cho đơn giản — migration
không cần async. URL lấy từ settings chứ không phải alembic.ini, để chỉ có
một nguồn cấu hình duy nhất.

Cách chạy:
    uv run alembic revision --autogenerate -m "mô tả"
    uv run alembic upgrade head

KHÔNG gọi upgrade trong lifespan của app — xem comment ở app/main.py.
"""

from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool
from sqlmodel import SQLModel

# Import để mọi bảng được đăng ký vào SQLModel.metadata trước khi autogenerate.
import app.models  # noqa: F401
from app.settings import settings

config = context.config
config.set_main_option("sqlalchemy.url", settings.DATABASE_URL_SYNC)

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = SQLModel.metadata


def run_migrations_offline() -> None:
    context.configure(
        url=settings.DATABASE_URL_SYNC,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
