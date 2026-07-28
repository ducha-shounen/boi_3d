"""Khởi tạo ứng dụng FastAPI."""

import logging
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api import admin, auth, health, history, me, tarot, tarot_stream
from app.db import SessionLocal
from app.services.user_service import bootstrap_admin
from app.settings import settings

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("astra")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    # LƯU Ý: không chạy `alembic upgrade` ở đây. FastAPI Cloud chạy nhiều
    # replica và có scale-to-zero, nên migration sẽ đua nhau và lặp lại mỗi
    # lần cold start. Chạy `alembic upgrade head` thủ công trước khi deploy.
    log.info("ASTRA khởi động · env=%s · prompt=%s", settings.ENV, settings.PROMPT_VERSION)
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

    # Phục vụ frontend đã build, NẾU có. Phải gắn SAU mọi route /api, nếu không
    # catch-all sẽ nuốt hết. Cùng một origin nghĩa là không cần CORS và cookie
    # refresh chạy đúng.
    #
    # Quy trình: cd astra-tarot && npm run build && cp -r dist/* ../BE/static/
    static_dir = Path(__file__).resolve().parent.parent / "static"
    if (static_dir / "index.html").exists():
        app.mount(
            "/assets",
            StaticFiles(directory=static_dir / "assets"),
            name="assets",
        )

        @app.get("/{duong_dan:path}", include_in_schema=False)
        async def spa(duong_dan: str) -> FileResponse:
            # React Router dùng client-side routing: mọi đường dẫn không phải
            # /api và không phải file tĩnh đều trả về index.html.
            tep = static_dir / duong_dan
            if duong_dan and tep.is_file():
                return FileResponse(tep)
            return FileResponse(static_dir / "index.html")

        log.info("Đang phục vụ frontend từ %s", static_dir)

    return app


app = create_app()
