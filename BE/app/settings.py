"""Cấu hình toàn ứng dụng, đọc từ biến môi trường / file .env.

Xem `.env.example` để biết ý nghĩa từng biến.
"""

from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # --- PostgreSQL --------------------------------------------------------
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/astra_tarot"
    DATABASE_URL_SYNC: str = "postgresql+psycopg://postgres:postgres@localhost:5432/astra_tarot"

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
    # Danh sách phân tách bằng dấu phẩy — để dạng str để pydantic-settings khỏi
    # cố json.loads() như với kiểu list.
    CORS_ORIGINS: str = "http://localhost:5173"
    COOKIE_SECURE: bool = False
    COOKIE_SAMESITE: Literal["lax", "strict", "none"] = "lax"

    # --- Admin đầu tiên ----------------------------------------------------
    BOOTSTRAP_ADMIN_USERNAME: str = "admin"
    BOOTSTRAP_ADMIN_PASSWORD: str = ""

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
