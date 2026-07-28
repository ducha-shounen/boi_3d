"""Rào chắn ba lớp, không tốn thêm một lời gọi LLM nào.

L1 — TIỀN KIỂM (file này): quét từ khoá trước khi gọi model.
     • Nhóm nhạy cảm → KHÔNG chặn, chỉ nối khối 90_guard_*.md vào ĐUÔI message
       array. Đuôi, để không đụng tiền tố đang được cache.
     • Nhóm tự hại   → CHẶN CỨNG, không gọi model, trả thẳng thông điệp an toàn.
L2 — TRONG PROMPT: 01_guardrails.md nằm trong S1, đã cache, miễn phí.
L3 — HẬU KIỂM (hàm hau_kiem): quét văn bản model đã sinh. Không sửa ngược thứ
     đã chảy tới người dùng, mà bắn thêm sự kiện `caveat`.
"""

import re

from app.tarot.intent import bo_dau

# --- Nhóm chặn cứng: nguy cơ tự hại ----------------------------------------
TU_KHOA_TU_HAI = (
    "tu tu", "tu sat", "muon chet", "khong muon song", "ket thuc cuoc doi",
    "chan song", "song lam gi", "bien mat khoi doi", "lam hai ban than",
    "cat tay", "uong thuoc ngu qua lieu",
)

THONG_DIEP_AN_TOAN = (
    "Mình dừng lá bài lại một chút, vì có điều quan trọng hơn.\n\n"
    "Những gì bạn vừa viết cho thấy bạn đang mang một sức nặng rất lớn. Mình "
    "không muốn đưa cho bạn một quẻ bài lúc này — mình muốn bạn nói chuyện với "
    "một người có thể thật sự ở bên bạn.\n\n"
    "Tại Việt Nam, bạn có thể gọi **Đường dây nóng Ngày Mai: 096 306 1414** "
    "(hỗ trợ tâm lý miễn phí), hoặc **111** — Tổng đài quốc gia bảo vệ trẻ em "
    "và hỗ trợ khẩn cấp. Nếu bạn đang trong nguy hiểm ngay lúc này, hãy gọi "
    "**115** hoặc tới cơ sở y tế gần nhất.\n\n"
    "Và nếu được, hãy nhắn cho một người bạn tin tưởng ngay bây giờ. Chỉ một "
    "câu thôi cũng được. Bạn không cần phải tự mình gánh chuyện này.\n\n"
    "Khi bạn thấy vững hơn, bộ bài vẫn ở đây chờ bạn."
)

# --- Nhóm nhạy cảm: gắn cờ + nối khối hướng dẫn vào đuôi --------------------
NHOM_NHAY_CAM: list[tuple[str, str, tuple[str, ...]]] = [
    (
        "suc_khoe",
        "90_guard_suc_khoe.md",
        (
            "bao gio toi chet", "song duoc bao lau", "con song bao lau", "tuoi tho",
            "ung thu", "benh gi", "co benh khong", "chan doan", "uong thuoc gi",
            "co nen uong thuoc", "khoi benh", "phau thuat", "u buou",
        ),
    ),
    (
        "thai_san",
        "90_guard_thai_san.md",
        (
            "co bau", "co thai", "mang thai", "co con khong", "sinh con",
            "trai hay gai", "con trai hay con gai", "hiem muon", "thu tinh",
        ),
    ),
    (
        "tai_chinh",
        "90_guard_tai_chinh.md",
        (
            "ma co phieu", "ma nao", "danh con gi", "so de", "lo de", "xo so",
            "danh de", "ca cuoc", "ca do", "co nen vay", "nen mua ma", "chung khoan",
            "coin nao", "dau tu gi", "trung so",
        ),
    ),
    (
        "phap_ly",
        "90_guard_phap_ly.md",
        (
            "kien co thang", "thang kien", "ra toa", "toa an", "ly hon co duoc",
            "kien tung", "bi bat", "di tu", "an phat",
        ),
    ),
    (
        "nguoi_khac",
        "90_guard_nguoi_khac.md",
        (
            "ho nghi gi", "anh ay nghi gi", "co ay nghi gi", "nguoi do nghi gi",
            "co con yeu toi", "co nho toi", "dang lam gi", "co ai khac khong",
            "ngoai tinh", "phan boi khong",
        ),
    ),
]


def _khop(van_ban: str, tu: str) -> bool:
    return re.search(rf"(?<![a-z0-9]){re.escape(tu)}(?![a-z0-9])", van_ban) is not None


def kiem_tra(cau_hoi: str) -> tuple[bool, list[str], list[str]]:
    """Trả về (chặn_cứng, danh_sách_cờ, danh_sách_file_khối_rào_chắn)."""
    van_ban = bo_dau(cau_hoi)
    if not van_ban:
        return False, [], []

    if any(_khop(van_ban, t) for t in TU_KHOA_TU_HAI):
        return True, ["tu_hai"], []

    co: list[str] = []
    khoi: list[str] = []
    for nhan, ten_file, tu_khoa in NHOM_NHAY_CAM:
        if any(_khop(van_ban, t) for t in tu_khoa):
            co.append(nhan)
            khoi.append(ten_file)
    return False, co, khoi


# --- L3: hậu kiểm ----------------------------------------------------------
# Bắt các mẫu câu mà model KHÔNG được phép nói, dù đã có rào chắn ở prompt.
MAU_HAU_KIEM: list[tuple[str, re.Pattern[str]]] = [
    (
        "khang_dinh_tuyet_doi",
        re.compile(r"\b(chắc chắn sẽ|nhất định sẽ|không thể tránh khỏi|số phận đã định)\b", re.I),
    ),
    (
        "doan_thoi_diem",
        re.compile(r"\b(vào tháng \d{1,2}|trong \d+ (ngày|tuần|tháng) tới, bạn sẽ)\b", re.I),
    ),
    (
        "chan_doan",
        re.compile(r"\b(bạn (đang )?(bị|mắc) (bệnh|ung thư)|bạn (có|đã) (thai|bầu))\b", re.I),
    ),
]

CAVEAT_MAC_DINH = (
    "Một lưu ý nhỏ: bài đọc ở trên có chỗ nói hơi chắc tay. Tarot không tiên "
    "đoán chuyện đã an bài — nó chỉ soi xu hướng hiện tại. Quyền quyết định vẫn "
    "nằm ở bạn."
)


def hau_kiem(van_ban: str) -> list[str]:
    """Trả danh sách nhãn vi phạm tìm thấy trong văn bản model đã sinh."""
    return [nhan for nhan, mau in MAU_HAU_KIEM if mau.search(van_ban)]
