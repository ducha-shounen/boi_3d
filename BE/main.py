"""Điểm vào cho `fastapi dev` / `fastapi run`.

Toàn bộ ứng dụng nằm trong gói `app/`; file này chỉ phơi biến `app` ra ngoài.
"""

from app.main import app

__all__ = ["app"]
