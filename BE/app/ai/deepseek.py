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


def get_client() -> AsyncOpenAI:
    global _client
    if _client is None:
        if not settings.DEEPSEEK_API_KEY:
            raise DeepSeekError("Chưa cấu hình DEEPSEEK_API_KEY.")
        _client = AsyncOpenAI(
            api_key=settings.DEEPSEEK_API_KEY,
            base_url=settings.DEEPSEEK_BASE_URL,
            timeout=settings.DEEPSEEK_TIMEOUT_S,
            max_retries=2,
        )
    return _client


class DeepSeekError(Exception):
    """Lỗi khi gọi model. Thông điệp đã sẵn sàng để hiện cho người dùng."""

    def __init__(self, message: str = "Vũ trụ đang bận, thử lại một chút nhé.") -> None:
        super().__init__(message)
        self.message = message


@dataclass
class ChatResult:
    """Gom kết quả sau khi stream xong."""

    text: str = ""
    reasoning: str = ""
    finish_reason: str | None = None
    usage: dict[str, Any] = field(default_factory=dict)
    model: str = ""


def _extract_usage(usage: Any) -> dict[str, Any]:
    """Trích số token, giữ cả hai trường cache của DeepSeek nếu có.

    `prompt_cache_hit_tokens` / `prompt_cache_miss_tokens` chính là thước đo
    xem thiết kế tiền tố bất biến có thật sự ăn tiền hay không.
    """
    if usage is None:
        return {}
    result = {
        "prompt_tokens": getattr(usage, "prompt_tokens", None),
        "completion_tokens": getattr(usage, "completion_tokens", None),
        "total_tokens": getattr(usage, "total_tokens", None),
    }
    for key in ("prompt_cache_hit_tokens", "prompt_cache_miss_tokens"):
        gt = getattr(usage, key, None)
        if gt is None and hasattr(usage, "model_extra"):
            gt = (usage.model_extra or {}).get(key)
        if gt is not None:
            result[key] = gt
    return {k: v for k, v in result.items() if v is not None}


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
    client = get_client()
    params: dict[str, Any] = {
        "model": model,
        "messages": messages,
        "max_tokens": max_tokens,
        "temperature": temperature,
        "stream": True,
        "stream_options": {"include_usage": True},
        "extra_body": _extra_body(thinking),
    }
    if thinking:
        params["reasoning_effort"] = settings.DEEPSEEK_REASONING_EFFORT

    try:
        stream = await client.chat.completions.create(**params)
    except Exception as exc:
        log.exception("Gọi DeepSeek thất bại")
        raise DeepSeekError() from exc

    try:
        async for chunk in stream:
            if chunk.usage is not None:
                # JSON chứ không phải repr() — bên nhận parse bằng json.loads,
                # không bao giờ dùng eval.
                yield ("usage", json.dumps(_extract_usage(chunk.usage)))
            if not chunk.choices:
                continue
            delta = chunk.choices[0].delta
            fr = chunk.choices[0].finish_reason

            reason = getattr(delta, "reasoning_content", None)
            if reason:
                yield ("thinking", reason)

            if delta.content:
                yield ("chunk", delta.content)

            if fr:
                yield ("finish", fr)
    except Exception as exc:
        log.exception("Đứt giữa chừng khi đang stream DeepSeek")
        raise DeepSeekError() from exc


async def chat_non_stream(
    messages: list[dict[str, str]],
    *,
    model: str,
    max_tokens: int,
    temperature: float,
    thinking: bool = False,
) -> ChatResult:
    """Đường dự phòng khi client không dùng được SSE."""
    client = get_client()
    params: dict[str, Any] = {
        "model": model,
        "messages": messages,
        "max_tokens": max_tokens,
        "temperature": temperature,
        "stream": False,
        "extra_body": _extra_body(thinking),
    }
    if thinking:
        params["reasoning_effort"] = settings.DEEPSEEK_REASONING_EFFORT

    try:
        res = await client.chat.completions.create(**params)
    except Exception as exc:
        log.exception("Gọi DeepSeek (không stream) thất bại")
        raise DeepSeekError() from exc

    choice = res.choices[0]
    return ChatResult(
        text=choice.message.content or "",
        reasoning=getattr(choice.message, "reasoning_content", "") or "",
        finish_reason=choice.finish_reason,
        usage=_extract_usage(res.usage),
        model=res.model or model,
    )
