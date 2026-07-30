"""Nạp và dựng prompt từ thư mục phiên bản (v1/, v2/…).

LUẬT CỨNG — đọc trước khi sửa file này:

    Khối S1 (tiền tố tĩnh) phải BẤT BIẾN từng byte giữa mọi user và mọi lời
    gọi. Tuyệt đối không nhét vào đó datetime.now(), tên người dùng, id, hay
    bất cứ thứ gì thay đổi giữa hai lần chạy. Thứ tự trường phải cố định —
    dùng list, không lặp qua dict không có thứ tự.

Lý do: DeepSeek tính tiền input cache-hit rẻ hơn cache-miss 50 lần
($0.0028 so với $0.14 mỗi triệu token). Toàn bộ bảng 78 lá ~10k token nằm
trong S1; chỉ cần một byte đổi là mất trắng cache cho cả lượt.

Kiểm chứng: GET /api/debug/prompt-prefix-hash — gọi trước và sau khi khởi động
lại phải ra cùng một giá trị.
"""

import hashlib
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml
from jinja2 import Environment, StrictUndefined, Template

from app.tarot.deck import get_deck

BASE_DIR = Path(__file__).resolve().parent

# trim_blocks/lstrip_blocks cho markdown gọn; StrictUndefined để lỗi thiếu biến
# nổ ngay lúc dev thay vì lặng lẽ render ra chuỗi rỗng.
_env = Environment(
    trim_blocks=True,
    lstrip_blocks=True,
    keep_trailing_newline=True,
    undefined=StrictUndefined,
    autoescape=False,
)


@dataclass(frozen=True)
class PromptBundle:
    version: str
    # S1 — tiền tố tĩnh, giống hệt cho mọi user.
    system_static: str
    prompt_hash: str
    params: dict[str, dict[str, Any]]
    deck_hash: str


@lru_cache(maxsize=64)
def _read(version: str, name: str) -> str:
    return (BASE_DIR / version / name).read_text(encoding="utf-8")


@lru_cache(maxsize=64)
def _template(version: str, name: str) -> Template:
    """Template ĐÃ COMPILE, cache theo (version, tên file).

    Không có cache thì mỗi tin nhắn và mỗi lượt bốc đều đọc lại file từ đĩa rồi
    parse Jinja lại từ đầu — hai việc đó nằm thẳng trên đường nóng.
    """
    return _env.from_string(_read(version, name))


def _render(version: str, name: str, **variables: Any) -> str:
    return _template(version, name).render(**variables)


def _deck_template_data() -> dict[str, Any]:
    """Chuẩn bị dữ liệu cho 02_deck_knowledge.md.j2 với THỨ TỰ CỐ ĐỊNH."""
    deck = get_deck()
    majors = [c for c in deck.cards if c["arcana"] == "major"]
    # Giữ đúng thứ tự chất như trong deck.json (wands, cups, swords, pentacles).
    suit_order = list(deck.suits.keys())
    minors = {
        s: [c for c in deck.cards if c["arcana"] == "minor" and c["suit"] == s]
        for s in suit_order
    }
    return {
        "majors": majors,
        "minors": minors,
        "suits": {s: deck.suits[s] for s in suit_order},
    }


@lru_cache(maxsize=4)
def get_prompt_bundle(version: str) -> PromptBundle:
    manifest = yaml.safe_load(_read(version, "manifest.yaml"))
    deck = get_deck()

    parts: list[str] = []
    for name in manifest["static_blocks"]:
        if name.endswith(".j2"):
            parts.append(_render(version, name, **_deck_template_data()))
        else:
            parts.append(_read(version, name))

    system_static = "\n\n---\n\n".join(p.strip() for p in parts)

    # blake2b 16 byte → 32 ký tự hex, khớp cột prompt_hash VARCHAR(32).
    prompt_hash = hashlib.blake2b(
        system_static.encode("utf-8"), digest_size=16
    ).hexdigest()

    return PromptBundle(
        version=version,
        system_static=system_static,
        prompt_hash=prompt_hash,
        params=manifest["params"],
        deck_hash=deck.hash,
    )


def render_user_context(version: str, **variables: Any) -> str:
    """S2 — hồ sơ + ký ức. Cố định trong suốt MỘT lượt (dựng từ snapshot)."""
    return _render(version, "10_user_context.md.j2", **variables)


def render_task_block(version: str, filename: str, **variables: Any) -> str:
    return _render(version, filename, **variables)


def read_guardrail_block(version: str, name: str) -> str:
    """Khối rào chắn theo chủ đề — nối vào ĐUÔI để không phá prefix cache."""
    return _read(version, name)
