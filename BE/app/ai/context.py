"""Dựng mảng message gửi cho DeepSeek.

BỐ CỤC — thiết kế để ăn prefix cache:

    [0] system  S1  tiền tố tĩnh   — GIỐNG HỆT mọi user, mọi lời gọi
    [1] system  S2  hồ sơ + ký ức  — GIỐNG HỆT trong suốt MỘT lượt
    [2] user    U0  câu hỏi + 3 lá — GIỐNG HỆT trong suốt MỘT lượt
    [3] user    T1  nhiệm vụ khai mở
    [4] assistant   (khai mở đã sinh)
    [5] user    T2  nhiệm vụ luận giải
    [6] assistant   (luận giải đã sinh)
    [7] user    Q1  câu hỏi tiếp
    ...

Mỗi lời gọi là phần MỞ RỘNG đúng nghĩa đen của lời gọi trước, nên cache ăn gần
trọn phần đầu. Khối rào chắn theo chủ đề được nối vào ĐUÔI, không bao giờ chèn
vào giữa.
"""

from typing import Any

from app.models.message import PHASE_CHAT, PHASE_OPENING, PHASE_INTERPRETATION
from app.models.reading import Reading
from app.prompts import registry
from app.tarot.deck import get_deck

TASK_TEMPLATE_BY_PHASE = {
    PHASE_OPENING: "20_task_opening.md.j2",
    PHASE_INTERPRETATION: "21_task_interpretation.md.j2",
    PHASE_CHAT: "22_task_chat.md.j2",
}

ORIENTATION_LABELS = {"upright": "Xuôi", "reversed": "Ngược"}


def describe_cards(reading: Reading) -> list[dict[str, Any]]:
    """Ghép thông tin 3 lá đã bốc với dữ liệu bộ bài."""
    deck = get_deck()
    result = []
    for c in reading.cards:
        cards = deck.get(c["card_id"]) or {}
        result.append(
            {
                "position": c["position"],
                "orientation": c["orientation"],
                "orientation_label": ORIENTATION_LABELS.get(c["orientation"], c["orientation"]),
                "name": cards.get("name", c["card_id"]),
                "arcana": cards.get("arcana"),
                "suit": cards.get("suit"),
                "number": cards.get("number"),
                "numeral": cards.get("numeral"),
                "subtitle": cards.get("subtitle", ""),
                "meaning": cards.get("upright" if c["orientation"] == "upright" else "reversed", ""),
                "keywords": cards.get("keywords", []),
            }
        )
    return result


def build_u0_block(reading: Reading) -> str:
    """Khối U0 — câu hỏi và trải bài. Cố định trong suốt một lượt."""
    cards = describe_cards(reading)
    deck = get_deck()

    lines = [
        "# TRẢI BÀI CỦA LƯỢT NÀY",
        "",
        f"**Câu hỏi:** {reading.question}",
        "",
        "**Ba lá đã được trao:**",
        "",
    ]
    for x in cards:
        chat = ""
        if x["suit"]:
            info = deck.suits.get(x["suit"], {})
            chat = f" · {info.get('name', x['suit'])} ({info.get('vi_element', '')})"
        arcana_label = "Ẩn Chính" if x["arcana"] == "major" else "Ẩn Phụ"
        lines.append(
            f"- **{x['position']}** — {x['name']} · {x['orientation_label']}"
            f"  \n  {arcana_label}{chat} · số {x['number']} ({x['numeral']})"
            f"  \n  khung nghĩa theo số: {x['meaning']}"
            f"  \n  từ khoá: {', '.join(x['keywords'])}"
        )

    # Tóm tắt tổ hợp — giúp model khỏi phải tự đếm và đỡ đếm sai.
    major_count = sum(1 for x in cards if x["arcana"] == "major")
    chats = [x["suit"] for x in cards if x["suit"]]
    reversed_count = sum(1 for x in cards if x["orientation"] == "reversed")
    lines += [
        "",
        "**Tổ hợp:**",
        f"- Ẩn Chính: {major_count}/3",
        f"- Chất xuất hiện: {', '.join(chats) if chats else 'không có Ẩn Phụ'}",
        f"- Lá ngược: {reversed_count}/3",
    ]
    return "\n".join(lines)


def build_messages(
    reading: Reading,
    *,
    phase: str,
    history: list[tuple[str, str]],
    guardrail_blocks: list[str] | None = None,
    follow_up_question: str | None = None,
) -> tuple[list[dict[str, str]], str]:
    """Dựng mảng message hoàn chỉnh.

    `history` là danh sách (role, content) của các lượt lời TRƯỚC ĐÓ, theo đúng
    thứ tự seq — gồm cả các khối chỉ dẫn nhiệm vụ ẩn, để replay chính xác.

    Trả về (messages, nội dung khối nhiệm vụ vừa dựng — để lưu vào DB).
    """
    version = reading.prompt_version
    prompt_bundle = registry.get_prompt_bundle(version)

    # S2 dựng từ ẢNH CHỤP ngữ cảnh lúc tạo lượt, không phải hồ sơ hiện tại.
    # Nhờ vậy người dùng sửa hồ sơ giữa chừng không phá cache và không đổi
    # giọng giữa cuộc trò chuyện.
    s2 = registry.render_user_context(version, **_build_context_vars(reading))

    messages: list[dict[str, str]] = [
        {"role": "system", "content": prompt_bundle.system_static},
        {"role": "system", "content": s2},
        {"role": "user", "content": build_u0_block(reading)},
    ]
    for role, content in history:
        messages.append({"role": role, "content": content})

    cards = describe_cards(reading)
    task_block = registry.render_task_block(
        version,
        TASK_TEMPLATE_BY_PHASE[phase],
        card_names=[x["name"] for x in cards],
        orientation_labels=[x["orientation_label"] for x in cards],
        follow_up_question=follow_up_question or "",
    )

    # Rào chắn theo chủ đề nối vào ĐUÔI khối nhiệm vụ — sau toàn bộ phần đang
    # được cache, nên không làm hỏng tiền tố.
    for filename in guardrail_blocks or []:
        task_block += "\n\n---\n\n" + registry.read_guardrail_block(version, filename)

    messages.append({"role": "user", "content": task_block})
    return messages, task_block


def _build_context_vars(reading: Reading) -> dict[str, Any]:
    """Đổ snapshot đã lưu thành biến cho 10_user_context.md.j2.

    Mọi khoá đều phải có mặt vì template dùng StrictUndefined.
    """
    snap = reading.context_snapshot or {}
    return {
        "profile_lines": snap.get("profile_lines") or [],
        "pronoun_form": snap.get("pronoun_form"),
        "summary": snap.get("summary"),
        "recurring_theme_label": snap.get("recurring_theme_label"),
        "frequent_cards_label": snap.get("frequent_cards_label"),
        "open_threads": snap.get("open_threads") or [],
        "avoid_topics_label": snap.get("avoid_topics_label"),
    }
