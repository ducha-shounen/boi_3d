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
from jinja2 import Environment, StrictUndefined

from app.tarot.deck import lay_deck

THU_MUC = Path(__file__).resolve().parent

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
class BoPrompt:
    version: str
    # S1 — tiền tố tĩnh, giống hệt cho mọi user.
    he_thong_tinh: str
    prompt_hash: str
    tham_so: dict[str, dict[str, Any]]
    deck_hash: str


def _doc(version: str, ten: str) -> str:
    return (THU_MUC / version / ten).read_text(encoding="utf-8")


def _render(version: str, ten: str, **bien: Any) -> str:
    return _env.from_string(_doc(version, ten)).render(**bien)


def _du_lieu_deck() -> dict[str, Any]:
    """Chuẩn bị dữ liệu cho 02_deck_knowledge.md.j2 với THỨ TỰ CỐ ĐỊNH."""
    deck = lay_deck()
    majors = [c for c in deck.cards if c["arcana"] == "major"]
    # Giữ đúng thứ tự chất như trong deck.json (wands, cups, swords, pentacles).
    thu_tu_chat = list(deck.suits.keys())
    minors = {
        s: [c for c in deck.cards if c["arcana"] == "minor" and c["suit"] == s]
        for s in thu_tu_chat
    }
    return {
        "majors": majors,
        "minors": minors,
        "suits": {s: deck.suits[s] for s in thu_tu_chat},
    }


@lru_cache(maxsize=4)
def lay_bo_prompt(version: str) -> BoPrompt:
    manifest = yaml.safe_load(_doc(version, "manifest.yaml"))
    deck = lay_deck()

    phan: list[str] = []
    for ten in manifest["khoi_tinh"]:
        if ten.endswith(".j2"):
            phan.append(_render(version, ten, **_du_lieu_deck()))
        else:
            phan.append(_doc(version, ten))

    he_thong_tinh = "\n\n---\n\n".join(p.strip() for p in phan)

    # blake2b 16 byte → 32 ký tự hex, khớp cột prompt_hash VARCHAR(32).
    prompt_hash = hashlib.blake2b(
        he_thong_tinh.encode("utf-8"), digest_size=16
    ).hexdigest()

    return BoPrompt(
        version=version,
        he_thong_tinh=he_thong_tinh,
        prompt_hash=prompt_hash,
        tham_so=manifest["tham_so"],
        deck_hash=deck.hash,
    )


def render_ngu_canh_user(version: str, **bien: Any) -> str:
    """S2 — hồ sơ + ký ức. Cố định trong suốt MỘT lượt (dựng từ snapshot)."""
    return _render(version, "10_user_context.md.j2", **bien)


def render_nhiem_vu(version: str, ten_file: str, **bien: Any) -> str:
    return _render(version, ten_file, **bien)


def doc_khoi_rao_chan(version: str, ten: str) -> str:
    """Khối rào chắn theo chủ đề — nối vào ĐUÔI để không phá prefix cache."""
    return _doc(version, ten)
