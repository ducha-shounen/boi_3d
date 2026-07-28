"""Kết nối PostgreSQL bất đồng bộ (SQLModel trên SQLAlchemy async)."""

from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.settings import settings

# statement_cache_size=0 là BẮT BUỘC khi đi qua pgbouncer ở chế độ transaction
# (Neon / Supabase pooled connection). Thiếu nó thì chạy ngon ở local rồi vỡ
# ngẫu nhiên trên production với lỗi "prepared statement already exists".
engine = create_async_engine(
    settings.DATABASE_URL,
    pool_size=5,
    max_overflow=5,
    pool_pre_ping=True,
    pool_recycle=300,
    connect_args={"statement_cache_size": 0},
    echo=False,
)

SessionLocal = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


async def get_session() -> AsyncGenerator[AsyncSession, None]:
    """Dependency của FastAPI: mở một session cho mỗi request."""
    async with SessionLocal() as session:
        yield session
