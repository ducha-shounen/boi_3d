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

from app.models.message import PHASE_CHAT, PHASE_KHAI_MO, PHASE_LUAN_GIAI
from app.models.reading import Reading
from app.prompts import registry
from app.tarot.deck import lay_deck

TEN_FILE_NHIEM_VU = {
    PHASE_KHAI_MO: "20_task_khai_mo.md.j2",
    PHASE_LUAN_GIAI: "21_task_luan_giai.md.j2",
    PHASE_CHAT: "22_task_chat.md.j2",
}

CHIEU_VI = {"upright": "Xuôi", "reversed": "Ngược"}


def mo_ta_la(reading: Reading) -> list[dict[str, Any]]:
    """Ghép thông tin 3 lá đã bốc với dữ liệu bộ bài."""
    deck = lay_deck()
    ra = []
    for c in reading.cards:
        la = deck.lay(c["card_id"]) or {}
        ra.append(
            {
                "position": c["position"],
                "orientation": c["orientation"],
                "chieu_vi": CHIEU_VI.get(c["orientation"], c["orientation"]),
                "name": la.get("name", c["card_id"]),
                "arcana": la.get("arcana"),
                "suit": la.get("suit"),
                "number": la.get("number"),
                "numeral": la.get("numeral"),
                "subtitle": la.get("subtitle", ""),
                "nghia": la.get("upright" if c["orientation"] == "upright" else "reversed", ""),
                "keywords": la.get("keywords", []),
            }
        )
    return ra


def dung_u0(reading: Reading) -> str:
    """Khối U0 — câu hỏi và trải bài. Cố định trong suốt một lượt."""
    la = mo_ta_la(reading)
    deck = lay_deck()

    dong = [
        "# TRẢI BÀI CỦA LƯỢT NÀY",
        "",
        f"**Câu hỏi:** {reading.question}",
        "",
        "**Ba lá đã được trao:**",
        "",
    ]
    for x in la:
        chat = ""
        if x["suit"]:
            info = deck.suits.get(x["suit"], {})
            chat = f" · {info.get('name', x['suit'])} ({info.get('vi_element', '')})"
        loai = "Ẩn Chính" if x["arcana"] == "major" else "Ẩn Phụ"
        dong.append(
            f"- **{x['position']}** — {x['name']} · {x['chieu_vi']}"
            f"  \n  {loai}{chat} · số {x['number']} ({x['numeral']})"
            f"  \n  khung nghĩa theo số: {x['nghia']}"
            f"  \n  từ khoá: {', '.join(x['keywords'])}"
        )

    # Tóm tắt tổ hợp — giúp model khỏi phải tự đếm và đỡ đếm sai.
    so_major = sum(1 for x in la if x["arcana"] == "major")
    chats = [x["suit"] for x in la if x["suit"]]
    so_nguoc = sum(1 for x in la if x["orientation"] == "reversed")
    dong += [
        "",
        "**Tổ hợp:**",
        f"- Ẩn Chính: {so_major}/3",
        f"- Chất xuất hiện: {', '.join(chats) if chats else 'không có Ẩn Phụ'}",
        f"- Lá ngược: {so_nguoc}/3",
    ]
    return "\n".join(dong)


def dung_messages(
    reading: Reading,
    *,
    phase: str,
    lich_su: list[tuple[str, str]],
    khoi_rao_chan: list[str] | None = None,
    cau_hoi_tiep: str | None = None,
) -> tuple[list[dict[str, str]], str]:
    """Dựng mảng message hoàn chỉnh.

    `lich_su` là danh sách (role, content) của các lượt lời TRƯỚC ĐÓ, theo đúng
    thứ tự seq — gồm cả các khối chỉ dẫn nhiệm vụ ẩn, để replay chính xác.

    Trả về (messages, nội dung khối nhiệm vụ vừa dựng — để lưu vào DB).
    """
    version = reading.prompt_version
    bo = registry.lay_bo_prompt(version)

    # S2 dựng từ ẢNH CHỤP ngữ cảnh lúc tạo lượt, không phải hồ sơ hiện tại.
    # Nhờ vậy người dùng sửa hồ sơ giữa chừng không phá cache và không đổi
    # giọng giữa cuộc trò chuyện.
    s2 = registry.render_ngu_canh_user(version, **_bien_ngu_canh(reading))

    messages: list[dict[str, str]] = [
        {"role": "system", "content": bo.he_thong_tinh},
        {"role": "system", "content": s2},
        {"role": "user", "content": dung_u0(reading)},
    ]
    for role, content in lich_su:
        messages.append({"role": role, "content": content})

    la = mo_ta_la(reading)
    nhiem_vu = registry.render_nhiem_vu(
        version,
        TEN_FILE_NHIEM_VU[phase],
        ten_la=[x["name"] for x in la],
        chieu_la=[x["chieu_vi"] for x in la],
        cau_hoi_tiep=cau_hoi_tiep or "",
    )

    # Rào chắn theo chủ đề nối vào ĐUÔI khối nhiệm vụ — sau toàn bộ phần đang
    # được cache, nên không làm hỏng tiền tố.
    for ten_file in khoi_rao_chan or []:
        nhiem_vu += "\n\n---\n\n" + registry.doc_khoi_rao_chan(version, ten_file)

    messages.append({"role": "user", "content": nhiem_vu})
    return messages, nhiem_vu


def _bien_ngu_canh(reading: Reading) -> dict[str, Any]:
    """Đổ snapshot đã lưu thành biến cho 10_user_context.md.j2.

    Mọi khoá đều phải có mặt vì template dùng StrictUndefined.
    """
    snap = reading.context_snapshot or {}
    return {
        "ho_so": snap.get("ho_so") or [],
        "xung_ho": snap.get("xung_ho"),
        "tom_tat": snap.get("tom_tat"),
        "chu_de_lap": snap.get("chu_de_lap"),
        "la_hay_ra": snap.get("la_hay_ra"),
        "chuyen_dang_do": snap.get("chuyen_dang_do") or [],
        "tranh_chu_de": snap.get("tranh_chu_de"),
    }
