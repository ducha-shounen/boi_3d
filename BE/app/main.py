"""Khởi tạo ứng dụng FastAPI."""

import asyncio
import logging
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from pathlib import Path

from alembic import command
from alembic.config import Config
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api import admin, auth, health, history, me, rank, tarot, tarot_stream, users
from app.db import SessionLocal
from app.services.user_service import bootstrap_admin
from app.settings import settings

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("astra")


async def _run_migrations() -> None:
    """Đưa schema lên `head` lúc khởi động.

    Gọi API Python của Alembic (không phải subprocess) để khỏi phụ thuộc PATH
    và thư mục hiện hành. `command.upgrade` là hàm đồng bộ nên phải đẩy sang
    thread khác, nếu không sẽ chặn cứng vòng lặp sự kiện. Nhiều replica cùng
    boot được chống đua bằng khoá tư vấn Postgres — xem MIGRATION_LOCK_ID
    trong migrations/env.py. Lỗi thì để ném ra: thà chết hẳn còn hơn phục vụ
    một dịch vụ không có schema.
    """
    be_root = Path(__file__).resolve().parent.parent  # thư mục BE/
    cfg = Config(str(be_root / "alembic.ini"))

    log.info("Đang chạy alembic upgrade head…")
    await asyncio.to_thread(command.upgrade, cfg, "head")
    log.info("Schema đã ở head.")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    log.info("ASTRA khởi động · env=%s · prompt=%s", settings.ENV, settings.PROMPT_VERSION)

    # Migration phải xong TRƯỚC bootstrap_admin — hàm đó ghi vào bảng users.
    if settings.AUTO_MIGRATE:
        await _run_migrations()
    else:
        log.info("AUTO_MIGRATE=false — bỏ qua migration, nhớ tự chạy trước khi deploy.")
    if not settings.deepseek_configured:
        log.warning("Chưa có DEEPSEEK_API_KEY — phần đọc bài sẽ không chạy được.")

    # Tạo admin đầu tiên nếu chưa có. An toàn khi nhiều replica cùng khởi động
    # (INSERT ... ON CONFLICT DO NOTHING) và không bao giờ ghi đè mật khẩu cũ.
    try:
        async with SessionLocal() as session:
            await bootstrap_admin(session)
    except Exception:
        log.exception("Bootstrap admin thất bại — app vẫn chạy tiếp.")

    yield
    log.info("ASTRA tắt.")


def create_app() -> FastAPI:
    app = FastAPI(
        title="ASTRA Tarot API",
        version="0.1.0",
        description="Backend đọc bài tarot bằng DeepSeek.",
        lifespan=lifespan,
    )

    # Ở local, frontend đi qua Vite proxy nên cùng origin và KHÔNG cần CORS.
    # Middleware này chỉ để dự phòng khi tách host.
    if settings.cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origins,
            allow_credentials=True,
            allow_methods=["*"],
            allow_headers=["*"],
        )

    app.include_router(health.router, prefix="/api")
    app.include_router(auth.router, prefix="/api")
    app.include_router(admin.router, prefix="/api")
    app.include_router(me.router, prefix="/api")
    app.include_router(tarot.router, prefix="/api")
    app.include_router(tarot_stream.router, prefix="/api")
    app.include_router(history.router, prefix="/api")
    app.include_router(rank.router, prefix="/api")
    app.include_router(users.router, prefix="/api")

    # Phục vụ frontend đã build, NẾU có. Phải gắn SAU mọi route /api, nếu không
    # catch-all sẽ nuốt hết. Cách chép dist/ vào đây: xem BE/README.md.
    static_dir = Path(__file__).resolve().parent.parent / "static"
    if (static_dir / "index.html").exists():
        app.mount(
            "/assets",
            StaticFiles(directory=static_dir / "assets"),
            name="assets",
        )

        @app.get("/{path:path}", include_in_schema=False)
        async def spa(path: str) -> FileResponse:
            # React Router dùng client-side routing: mọi đường dẫn không phải
            # /api và không phải file tĩnh đều trả về index.html.
            file_path = static_dir / path
            if path and file_path.is_file():
                return FileResponse(file_path)
            return FileResponse(static_dir / "index.html")

        log.info("Đang phục vụ frontend từ %s", static_dir)

    return app


app = create_app()
