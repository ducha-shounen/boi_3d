"""Cấu hình Alembic.

Dùng driver psycopg (đồng bộ) cho đơn giản — migration không cần async. URL
lấy từ `settings.database_url_sync`, tức SUY RA từ chính DATABASE_URL mà app
đang dùng, chứ không phải một biến môi trường riêng và cũng không phải
alembic.ini. Nhờ vậy không bao giờ có chuyện app chạy trên DB này còn
migration lại chạy trên DB khác.

Cách chạy:
    uv run alembic revision --autogenerate -m "mô tả"
    uv run alembic upgrade head

KHÔNG gọi upgrade trong lifespan của app — xem comment ở app/main.py.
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
KHOA_MIGRATION = 8_274_193_055_471_002


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        # Khoá TRƯỚC khi làm bất cứ việc gì.
        #
        # FastAPI Cloud chạy nhiều replica và có scale-to-zero, nên khi bật
        # AUTO_MIGRATE thì cả một loạt tiến trình cùng gọi `upgrade head` trong
        # vài mili-giây. Không có khoá thì chúng cùng đọc thấy alembic_version
        # đang ở revision cũ và cùng chạy CREATE TABLE — replica thua cuộc chết
        # với "relation already exists", hoặc tệ hơn là hai bên deadlock nhau
        # trên khoá DDL của Postgres.
        #
        # pg_advisory_lock chặn (chứ không phải trả về false), nên replica đến
        # sau chỉ đứng đợi rồi chạy `upgrade head` và thấy không còn gì để làm.
        # Khoá gắn với SESSION nên nếu tiến trình chết giữa chừng, Postgres tự
        # nhả — không bao giờ kẹt vĩnh viễn.
        connection.execute(text("SELECT pg_advisory_lock(:khoa)"), {"khoa": KHOA_MIGRATION})
        # commit() ở đây KHÔNG thừa và cũng không nhả khoá.
        #
        # SQLAlchemy 2.0 tự mở transaction ở câu lệnh đầu tiên. Nếu để nguyên,
        # Alembic sẽ chạy toàn bộ migration lồng trong transaction đó, rồi lúc
        # đóng connection SQLAlchemy ROLLBACK — log vẫn in "Running upgrade…"
        # đủ ba bước nhưng database trống trơn. Im lặng và rất khó ngờ.
        #
        # Đóng nó lại để Alembic tự quản lý giao dịch của mình. Khoá tư vấn gắn
        # với SESSION chứ không phải transaction nên commit không đụng tới nó.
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
                text("SELECT pg_advisory_unlock(:khoa)"), {"khoa": KHOA_MIGRATION}
            )
            connection.commit()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
