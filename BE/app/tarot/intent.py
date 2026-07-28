"""Phân loại ý định câu hỏi bằng từ khoá tiếng Việt.

CHỦ Ý: nhãn này CHỈ dùng để thống kê và lọc lịch sử. KHÔNG dùng để lái prompt
— model tự phân loại lấy trong đầu nó (xem prompts/v1/05_intent.md). Lý do:
một nhãn sai do trùng từ khoá sẽ kéo cả bài đọc đi lệch, mà lợi ích thì không
đáng gì.
"""

import re
import unicodedata

# Thứ tự có ý nghĩa: nhóm đứng trước thắng khi câu hỏi chạm nhiều nhóm.
#
# CẨN TRỌNG khi thêm từ khoá: ta so khớp trên văn bản ĐÃ BỎ DẤU, nên nhiều từ
# khác nhau sẽ đụng nhau. Các trường hợp đã vấp và phải loại bỏ:
#   "cua"  → "của" (cực kỳ phổ biến) đụng "cua" nghĩa tán tỉnh
#   "thi"  → "thì" đụng "thi cử"
#   "nen"  → "nền" đụng "nên"
#   "dau"  → "đâu"/"dấu" đụng "đau"
#   "om"   → "ôm" đụng "ốm"
#   "vo"   → "vô"/"võ" đụng "vợ"
# Quy tắc: từ một âm tiết hầu như luôn nguy hiểm — hãy dùng cụm hai âm tiết.
TU_KHOA: list[tuple[str, tuple[str, ...]]] = [
    (
        "suc-khoe",
        (
            "suc khoe", "benh", "bi om", "di kham", "thuoc men", "uong thuoc",
            "mat ngu", "stress", "tram cam", "co the", "ung thu", "dau om",
        ),
    ),
    (
        "tinh-cam",
        (
            "tinh cam", "tinh yeu", "nguoi yeu", "ban trai", "ban gai", "chong",
            "hen ho", "thich nguoi", "chia tay", "quay lai", "dam cuoi", "hon nhan",
            "crush", "tinh duyen", "nguoi ay", "moi quan he", "yeu duong", "vo chong",
        ),
    ),
    (
        "tai-chinh",
        (
            "tien bac", "tai chinh", "luong", "cong no", "vay von", "dau tu",
            "chung khoan", "co phieu", "kinh doanh", "buon ban", "mua nha", "mua xe",
            "tiet kiem", "lam giau", "thu nhap", "lo de",
        ),
    ),
    (
        "su-nghiep",
        (
            "cong viec", "su nghiep", "nghe nghiep", "cong ty", "sep", "dong nghiep",
            "thang chuc", "nghi viec", "chuyen viec", "phong van", "du an",
            "khoi nghiep", "hoc hanh", "thi cu", "di hoc", "du hoc", "bang cap",
            "truong hoc", "deadline",
        ),
    ),
    (
        "gia-dinh",
        (
            "gia dinh", "bo me", "cha me", "ba me", "con cai", "anh chi em",
            "ho hang", "nha cua",
        ),
    ),
    (
        "quyet-dinh",
        (
            "co nen", "khong nen", "lua chon", "quyet dinh", "hay la", "di hay",
            "nen chon", "lam gi", "huong nao", "nga re",
        ),
    ),
    (
        "nguoi-khac",
        ("nguoi do", "anh ay", "co ay", "ho nghi", "ban ay", "doi phuong"),
    ),
    (
        "ban-than",
        (
            "ban than", "toi la ai", "y nghia", "con duong", "muc dich", "tam linh",
            "chua lanh", "truong thanh", "phat trien", "tap trung", "can tro",
        ),
    ),
]

MAC_DINH = "mo-ho"


def bo_dau(s: str) -> str:
    """Bỏ dấu tiếng Việt để so khớp cả khi người dùng gõ không dấu."""
    s = unicodedata.normalize("NFD", s.lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = s.replace("đ", "d")
    return re.sub(r"\s+", " ", s).strip()


def _khop(van_ban: str, tu: str) -> bool:
    """So khớp theo RANH GIỚI TỪ, không phải substring.

    Nếu dùng substring thì "hoc" sẽ khớp trong "học" lẫn "khoc", "thoc"…
    """
    return re.search(rf"(?<![a-z0-9]){re.escape(tu)}(?![a-z0-9])", van_ban) is not None


def phan_loai(cau_hoi: str) -> str:
    van_ban = bo_dau(cau_hoi)
    if not van_ban:
        return MAC_DINH
    for nhan, tu_khoa in TU_KHOA:
        if any(_khop(van_ban, t) for t in tu_khoa):
            return nhan
    return MAC_DINH
