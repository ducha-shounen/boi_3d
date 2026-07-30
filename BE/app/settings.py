"""Cấu hình toàn ứng dụng, đọc từ biến môi trường / file .env.

Xem `.env.example` để biết ý nghĩa từng biến.
"""

from functools import lru_cache
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url

# Tham số chỉ asyncpg hiểu — phải gỡ ra khi dựng URL cho psycopg.
_ASYNCPG_ONLY_PARAMS = ("prepared_statement_cache_size", "statement_cache_size")

# Tham số của libpq mà asyncpg không nhận. Neon gắn sẵn `channel_binding` vào
# chuỗi nó đưa cho người dùng, và nó sẽ làm asyncpg.connect() ném TypeError.
_LIBPQ_ONLY_PARAMS = ("channel_binding", "gssencmode", "target_session_attrs")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Dán thẳng chuỗi Neon/Supabase/RDS/Heroku được — validator bên dưới tự
    # chuẩn hoá về dạng asyncpg. Bản psycopg cho Alembic suy ra ở database_url_sync.
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/astra_tarot"

    @field_validator("DATABASE_URL")
    @classmethod
    def normalize_database_url(cls, v: str) -> str:
        """Ép chuỗi kết nối về đúng dạng asyncpg, dù người dùng dán vào cái gì.

        Chuỗi mà Neon/Supabase/RDS đưa hỏng theo hai cách khó đoán: thiếu
        `+asyncpg` thì SQLAlchemy chọn psycopg2 và chết với ModuleNotFoundError
        chẳng liên quan; còn `sslmode`/`channel_binding` là tên của libpq, asyncpg
        không hiểu và ném TypeError. Dịch máy móc ở đây rẻ hơn nhiều so với việc
        phát hiện ra sau khi container đã chết trên production.
        """
        url = make_url(v)

        # `postgres://` là dạng cũ kiểu Heroku, SQLAlchemy 2.0 không nhận nữa.
        if url.get_backend_name() in ("postgresql", "postgres"):
            url = url.set(drivername="postgresql+asyncpg")

        q = dict(url.query)
        if (sslmode := q.pop("sslmode", None)) is not None:
            q.setdefault("ssl", sslmode)
        for key in _LIBPQ_ONLY_PARAMS:
            q.pop(key, None)

        return url.set(query=q).render_as_string(hide_password=False)

    # Phiên đăng nhập
    JWT_SECRET: str = ""
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_MINUTES: int = 30
    REFRESH_TOKEN_DAYS: int = 30

    # DeepSeek
    DEEPSEEK_API_KEY: str = ""
    DEEPSEEK_BASE_URL: str = "https://api.deepseek.com"
    DEEPSEEK_MODEL: str = "deepseek-v4-flash"
    DEEPSEEK_MODEL_INTERPRETATION: str = "deepseek-v4-flash"
    DEEPSEEK_THINKING_INTERPRETATION: bool = True
    DEEPSEEK_REASONING_EFFORT: Literal["low", "medium", "high"] = "high"
    DEEPSEEK_TIMEOUT_S: int = 120

    # Prompt & bốc bài
    PROMPT_VERSION: str = "v1"
    ENTROPY_PEPPER: str = ""
    MAX_READINGS_PER_DAY: int = 20

    # Dev / triển khai
    ENV: Literal["local", "prod"] = "local"

    # Chạy `alembic upgrade head` lúc khởi động, vì FastAPI Cloud không có bước
    # release riêng. Đặt false nếu quy trình deploy của bạn tự chạy migration —
    # đó vẫn là cách sạch hơn.
    AUTO_MIGRATE: bool = True
    # Danh sách phân tách bằng dấu phẩy — để dạng str để pydantic-settings khỏi
    # cố json.loads() như với kiểu list.
    CORS_ORIGINS: str = "http://localhost:5173"
    COOKIE_SECURE: bool = False
    COOKIE_SAMESITE: Literal["lax", "strict", "none"] = "lax"

    # Admin đầu tiên
    BOOTSTRAP_ADMIN_USERNAME: str = "admin"
    BOOTSTRAP_ADMIN_PASSWORD: str = ""

    @property
    def database_url_sync(self) -> str:
        """URL đồng bộ (psycopg) cho Alembic, SUY RA từ DATABASE_URL.

        Một nguồn sự thật duy nhất. Tách thành hai biến môi trường riêng là cái
        bẫy im lặng: quên sửa một dòng lúc deploy thì app chạy DB production
        còn `alembic upgrade` migrate DB local, không có gì báo lỗi.
        """
        url = make_url(self.DATABASE_URL).set(drivername="postgresql+psycopg")

        q = dict(url.query)
        # asyncpg gọi tham số TLS là `ssl`, psycopg gọi là `sslmode`.
        if (ssl := q.pop("ssl", None)) is not None:
            q.setdefault("sslmode", ssl)
        # Các tham số riêng của asyncpg sẽ làm psycopg ném lỗi — gỡ đi.
        for key in _ASYNCPG_ONLY_PARAMS:
            q.pop(key, None)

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
