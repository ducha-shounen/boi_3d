"""Cấu hình toàn ứng dụng, đọc từ biến môi trường / file .env.

Xem `.env.example` để biết ý nghĩa từng biến.
"""

from functools import lru_cache
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url

# Tham số chỉ asyncpg hiểu — phải gỡ ra khi dựng URL cho psycopg.
_CHI_ASYNCPG = ("prepared_statement_cache_size", "statement_cache_size")

# Tham số của libpq mà asyncpg không nhận. Neon gắn sẵn `channel_binding` vào
# chuỗi nó đưa cho người dùng, và nó sẽ làm asyncpg.connect() ném TypeError.
_CHI_LIBPQ = ("channel_binding", "gssencmode", "target_session_attrs")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # --- PostgreSQL --------------------------------------------------------
    # CHỈ MỘT biến. Bản đồng bộ cho Alembic được suy ra ở `database_url_sync`
    # bên dưới, không khai báo riêng — xem lý do ở đó.
    #
    # Dán thẳng chuỗi Neon/Supabase/RDS/Heroku vào đây được: validator bên dưới
    # tự chuẩn hoá về dạng asyncpg.
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/astra_tarot"

    @field_validator("DATABASE_URL")
    @classmethod
    def chuan_hoa_database_url(cls, v: str) -> str:
        """Ép chuỗi kết nối về đúng dạng asyncpg, dù người dùng dán vào cái gì.

        Mọi nhà cung cấp DB đám mây đều đưa chuỗi dạng
            postgresql://user:pass@host/db?sslmode=require&channel_binding=require
        Dán nguyên vào đây thì hỏng theo hai cách, và cả hai đều khó đoán:

        1. Thiếu `+asyncpg` → SQLAlchemy mặc định chọn dialect psycopg2, mà dự
           án này dùng psycopg v3, nên chết lúc khởi động với
           `ModuleNotFoundError: No module named 'psycopg2'` — một thông báo
           chẳng liên quan gì tới thứ thật sự sai.
        2. `sslmode` / `channel_binding` là tên tham số của libpq. asyncpg gọi
           TLS là `ssl` và không biết `channel_binding` là gì, nên ném
           `TypeError: connect() got an unexpected keyword argument`.

        Chuẩn hoá ở đây thay vì bắt người triển khai tự sửa: nó chỉ là dịch
        máy móc giữa hai bộ tên, và bắt tay vào sửa chỉ sau khi container đã
        chết trên production thì quá muộn.
        """
        url = make_url(v)

        # `postgres://` là dạng cũ kiểu Heroku, SQLAlchemy 2.0 không nhận nữa.
        if url.get_backend_name() in ("postgresql", "postgres"):
            url = url.set(drivername="postgresql+asyncpg")

        q = dict(url.query)
        if (che_do := q.pop("sslmode", None)) is not None:
            q.setdefault("ssl", che_do)
        for khoa in _CHI_LIBPQ:
            q.pop(khoa, None)

        return url.set(query=q).render_as_string(hide_password=False)

    # --- Phiên đăng nhập ---------------------------------------------------
    JWT_SECRET: str = ""
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_MINUTES: int = 30
    REFRESH_TOKEN_DAYS: int = 30

    # --- DeepSeek ----------------------------------------------------------
    DEEPSEEK_API_KEY: str = ""
    DEEPSEEK_BASE_URL: str = "https://api.deepseek.com"
    DEEPSEEK_MODEL: str = "deepseek-v4-flash"
    DEEPSEEK_MODEL_LUAN_GIAI: str = "deepseek-v4-flash"
    DEEPSEEK_THINKING_LUAN_GIAI: bool = True
    DEEPSEEK_REASONING_EFFORT: Literal["low", "medium", "high"] = "high"
    DEEPSEEK_TIMEOUT_S: int = 120

    # --- Prompt & bốc bài --------------------------------------------------
    PROMPT_VERSION: str = "v1"
    ENTROPY_PEPPER: str = ""
    MAX_READINGS_PER_DAY: int = 20

    # --- Dev / triển khai --------------------------------------------------
    ENV: Literal["local", "prod"] = "local"

    # Chạy `alembic upgrade head` ngay lúc khởi động.
    #
    # Bật vì nền tảng đang dùng (FastAPI Cloud) không có bước release riêng để
    # chạy migration trước khi mở cửa. Đánh đổi và cách đã xử lý xem chú thích
    # ở `_chay_migration` trong app/main.py.
    #
    # Đặt false nếu bạn có bước migrate riêng trong quy trình deploy — đó vẫn
    # là cách sạch hơn.
    AUTO_MIGRATE: bool = True
    # Danh sách phân tách bằng dấu phẩy — để dạng str để pydantic-settings khỏi
    # cố json.loads() như với kiểu list.
    CORS_ORIGINS: str = "http://localhost:5173"
    COOKIE_SECURE: bool = False
    COOKIE_SAMESITE: Literal["lax", "strict", "none"] = "lax"

    # --- Admin đầu tiên ----------------------------------------------------
    BOOTSTRAP_ADMIN_USERNAME: str = "admin"
    BOOTSTRAP_ADMIN_PASSWORD: str = ""

    @property
    def database_url_sync(self) -> str:
        """URL đồng bộ (psycopg) cho Alembic, SUY RA từ DATABASE_URL.

        Trước đây đây là một biến môi trường riêng, và nó là một cái bẫy: hai
        biến trỏ hai nơi khác nhau thì không có gì báo lỗi cả. Deploy mà quên
        sửa một dòng là app chạy trên DB production còn `alembic upgrade` lại
        lặng lẽ migrate DB local — hoặc ngược lại.

        Chỉ có đúng một nguồn sự thật thì mất hẳn cả lớp lỗi đó, và người dùng
        cũng khỏi phải tự tay dịch `ssl=` (tên của asyncpg) sang `sslmode=`
        (tên của libpq/psycopg) — chỗ mà các chuỗi kết nối Neon/Supabase/RDS
        dán vào là sai ngay.
        """
        url = make_url(self.DATABASE_URL).set(drivername="postgresql+psycopg")

        q = dict(url.query)
        # asyncpg gọi tham số TLS là `ssl`, psycopg gọi là `sslmode`.
        if (ssl := q.pop("ssl", None)) is not None:
            q.setdefault("sslmode", ssl)
        # Các tham số riêng của asyncpg sẽ làm psycopg ném lỗi — gỡ đi.
        for khoa in _CHI_ASYNCPG:
            q.pop(khoa, None)

        return url.set(query=q).render_as_string(hide_password=False)

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def deepseek_configured(self) -> bool:
        return bool(self.DEEPSEEK_API_KEY)

    @property
    def entropy_pepper_bytes(self) -> bytes:
        # blake2b giới hạn khoá tối đa 64 byte.
        return self.ENTROPY_PEPPER.encode("utf-8")[:64]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
