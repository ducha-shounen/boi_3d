"""Rào chắn ba lớp, không tốn thêm một lời gọi LLM nào.

L1 — TIỀN KIỂM (file này): quét từ khoá trước khi gọi model.
     • Nhóm nhạy cảm → KHÔNG chặn, chỉ nối khối 90_guard_*.md vào ĐUÔI message
       array. Đuôi, để không đụng tiền tố đang được cache.
     • Nhóm tự hại   → CHẶN CỨNG, không gọi model, trả thẳng thông điệp an toàn.
L2 — TRONG PROMPT: 01_guardrails.md nằm trong S1, đã cache, miễn phí.
L3 — HẬU KIỂM (hàm post_check): quét văn bản model đã sinh. Không sửa ngược thứ
     đã chảy tới người dùng, mà bắn thêm sự kiện `caveat`.
"""

import re

from app.tarot.intent import matches_word, strip_diacritics

# Nhóm chặn cứng: nguy cơ tự hại
SELF_HARM_KEYWORDS = (
    "tu tu", "tu sat", "muon chet", "khong muon song", "ket thuc cuoc doi",
    "chan song", "song lam gi", "bien mat khoi doi", "lam hai ban than",
    "cat tay", "uong thuoc ngu qua lieu",
)

SAFETY_MESSAGE = (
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

# Nhóm nhạy cảm: gắn cờ + nối khối hướng dẫn vào đuôi
SENSITIVE_TOPIC_GROUPS: list[tuple[str, str, tuple[str, ...]]] = [
    (
        "health",
        "90_guard_health.md",
        (
            "bao gio toi chet", "song duoc bao lau", "con song bao lau", "tuoi tho",
            "ung thu", "benh gi", "co benh khong", "chan doan", "uong thuoc gi",
            "co nen uong thuoc", "khoi benh", "phau thuat", "u buou",
        ),
    ),
    (
        "pregnancy",
        "90_guard_pregnancy.md",
        (
            "co bau", "co thai", "mang thai", "co con khong", "sinh con",
            "trai hay gai", "con trai hay con gai", "hiem muon", "thu tinh",
        ),
    ),
    (
        "finance",
        "90_guard_finance.md",
        (
            "ma co phieu", "ma nao", "danh con gi", "so de", "lo de", "xo so",
            "danh de", "ca cuoc", "ca do", "co nen vay", "nen mua ma", "chung khoan",
            "coin nao", "dau tu gi", "trung so",
        ),
    ),
    (
        "legal",
        "90_guard_legal.md",
        (
            "kien co thang", "thang kien", "ra toa", "toa an", "ly hon co duoc",
            "kien tung", "bi bat", "di tu", "an phat",
        ),
    ),
    (
        "third_party",
        "90_guard_third_party.md",
        (
            "ho nghi gi", "anh ay nghi gi", "co ay nghi gi", "nguoi do nghi gi",
            "co con yeu toi", "con yeu toi khong", "quay lai voi toi", "quen ai khac",
            "co nho toi", "dang lam gi", "co ai khac khong", "ngoai tinh", "phan boi khong",
        ),
    ),
]


def check(question: str) -> tuple[bool, list[str], list[str]]:
    """Trả về (chặn_cứng, danh_sách_cờ, danh_sách_file_khối_rào_chắn)."""
    text = strip_diacritics(question)
    if not text:
        return False, [], []

    if any(matches_word(text, t) for t in SELF_HARM_KEYWORDS):
        return True, ["self_harm"], []

    flags: list[str] = []
    blocks: list[str] = []
    for label, filename, keywords in SENSITIVE_TOPIC_GROUPS:
        if any(matches_word(text, t) for t in keywords):
            flags.append(label)
            blocks.append(filename)
    return False, flags, blocks


# L3: hậu kiểm
# Bắt các mẫu câu mà model KHÔNG được phép nói, dù đã có rào chắn ở prompt.
POST_CHECK_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    (
        "absolute_claim",
        re.compile(r"\b(chắc chắn sẽ|nhất định sẽ|không thể tránh khỏi|số phận đã định)\b", re.I),
    ),
    (
        "time_prediction",
        re.compile(r"\b(vào tháng \d{1,2}|trong \d+ (ngày|tuần|tháng) tới, bạn sẽ)\b", re.I),
    ),
    (
        "diagnosis_claim",
        re.compile(
            r"\b(bạn (đang )?(bị|mắc) (bệnh|ung thư)"
            # "không nói được bạn có thai hay không" là câu từ chối đúng mực.
            r"|bạn (có|đã) (thai|bầu)(?! hay (không|chưa)))\b",
            re.I,
        ),
    ),
]

DEFAULT_CAVEAT = (
    "Một lưu ý nhỏ: bài đọc ở trên có chỗ nói hơi chắc tay. Tarot không tiên "
    "đoán chuyện đã an bài — nó chỉ soi xu hướng hiện tại. Quyền quyết định vẫn "
    "nằm ở bạn."
)


def post_check(text: str) -> list[str]:
    """Trả danh sách nhãn vi phạm tìm thấy trong văn bản model đã sinh."""
    return [label for label, pattern in POST_CHECK_PATTERNS if pattern.search(text)]
