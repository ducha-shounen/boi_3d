"""Cầu nối tới DeepSeek qua SDK OpenAI (API của họ tương thích OpenAI).

LƯU Ý VỀ MODEL: `deepseek-chat` và `deepseek-reasoner` đã bị khai tử ngày
2026/07/24. Model hiện hành là `deepseek-v4-flash` và `deepseek-v4-pro`.
Chế độ suy nghĩ bật bằng extra_body={"thinking": {"type": "enabled"}}.

Giá: input cache-HIT rẻ hơn cache-MISS khoảng 50 lần. Toàn bộ thiết kế mảng
message xoay quanh việc giữ tiền tố bất biến — xem app/prompts/registry.py.
"""

import json
import logging
from collections.abc import AsyncIterator
from dataclasses import dataclass, field
from typing import Any

from openai import AsyncOpenAI

from app.settings import settings

log = logging.getLogger("astra.deepseek")

_client: AsyncOpenAI | None = None


def lay_client() -> AsyncOpenAI:
    global _client
    if _client is None:
        if not settings.DEEPSEEK_API_KEY:
            raise LoiDeepSeek("Chưa cấu hình DEEPSEEK_API_KEY.")
        _client = AsyncOpenAI(
            api_key=settings.DEEPSEEK_API_KEY,
            base_url=settings.DEEPSEEK_BASE_URL,
            timeout=settings.DEEPSEEK_TIMEOUT_S,
            max_retries=2,
        )
    return _client


class LoiDeepSeek(Exception):
    """Lỗi khi gọi model. Thông điệp đã sẵn sàng để hiện cho người dùng."""

    def __init__(self, thong_diep: str = "Vũ trụ đang bận, thử lại một chút nhé.") -> None:
        super().__init__(thong_diep)
        self.thong_diep = thong_diep


@dataclass
class KetQuaStream:
    """Gom kết quả sau khi stream xong."""

    van_ban: str = ""
    suy_nghi: str = ""
    finish_reason: str | None = None
    usage: dict[str, Any] = field(default_factory=dict)
    model: str = ""


def _doc_usage(usage: Any) -> dict[str, Any]:
    """Trích số token, giữ cả hai trường cache của DeepSeek nếu có.

    `prompt_cache_hit_tokens` / `prompt_cache_miss_tokens` chính là thước đo
    xem thiết kế tiền tố bất biến có thật sự ăn tiền hay không.
    """
    if usage is None:
        return {}
    ra = {
        "prompt_tokens": getattr(usage, "prompt_tokens", None),
        "completion_tokens": getattr(usage, "completion_tokens", None),
        "total_tokens": getattr(usage, "total_tokens", None),
    }
    for ten in ("prompt_cache_hit_tokens", "prompt_cache_miss_tokens"):
        gt = getattr(usage, ten, None)
        if gt is None and hasattr(usage, "model_extra"):
            gt = (usage.model_extra or {}).get(ten)
        if gt is not None:
            ra[ten] = gt
    return {k: v for k, v in ra.items() if v is not None}


def _extra_body(thinking: bool) -> dict[str, Any]:
    if not thinking:
        return {"thinking": {"type": "disabled"}}
    return {"thinking": {"type": "enabled"}}


async def stream_chat(
    messages: list[dict[str, str]],
    *,
    model: str,
    max_tokens: int,
    temperature: float,
    thinking: bool = False,
) -> AsyncIterator[tuple[str, str]]:
    """Sinh ra các cặp (loại, mảnh) với loại ∈ {'thinking', 'chunk', 'done'}.

    Mảnh của sự kiện 'done' là chuỗi rỗng; phần tổng kết lấy qua biến bao ngoài
    (xem gọi_stream_gom).
    """
    client = lay_client()
    tham_so: dict[str, Any] = {
        "model": model,
        "messages": messages,
        "max_tokens": max_tokens,
        "temperature": temperature,
        "stream": True,
        "stream_options": {"include_usage": True},
        "extra_body": _extra_body(thinking),
    }
    if thinking:
        tham_so["reasoning_effort"] = settings.DEEPSEEK_REASONING_EFFORT

    try:
        stream = await client.chat.completions.create(**tham_so)
    except Exception as exc:
        log.exception("Gọi DeepSeek thất bại")
        raise LoiDeepSeek() from exc

    try:
        async for chunk in stream:
            if chunk.usage is not None:
                # JSON chứ không phải repr() — bên nhận parse bằng json.loads,
                # không bao giờ dùng eval.
                yield ("usage", json.dumps(_doc_usage(chunk.usage)))
            if not chunk.choices:
                continue
            delta = chunk.choices[0].delta
            fr = chunk.choices[0].finish_reason

            ly_do = getattr(delta, "reasoning_content", None)
            if ly_do:
                yield ("thinking", ly_do)

            if delta.content:
                yield ("chunk", delta.content)

            if fr:
                yield ("finish", fr)
    except Exception as exc:
        log.exception("Đứt giữa chừng khi đang stream DeepSeek")
        raise LoiDeepSeek() from exc


async def chat_khong_stream(
    messages: list[dict[str, str]],
    *,
    model: str,
    max_tokens: int,
    temperature: float,
    thinking: bool = False,
) -> KetQuaStream:
    """Đường dự phòng khi client không dùng được SSE."""
    client = lay_client()
    tham_so: dict[str, Any] = {
        "model": model,
        "messages": messages,
        "max_tokens": max_tokens,
        "temperature": temperature,
        "stream": False,
        "extra_body": _extra_body(thinking),
    }
    if thinking:
        tham_so["reasoning_effort"] = settings.DEEPSEEK_REASONING_EFFORT

    try:
        res = await client.chat.completions.create(**tham_so)
    except Exception as exc:
        log.exception("Gọi DeepSeek (không stream) thất bại")
        raise LoiDeepSeek() from exc

    lua_chon = res.choices[0]
    return KetQuaStream(
        van_ban=lua_chon.message.content or "",
        suy_nghi=getattr(lua_chon.message, "reasoning_content", "") or "",
        finish_reason=lua_chon.finish_reason,
        usage=_doc_usage(res.usage),
        model=res.model or model,
    )
