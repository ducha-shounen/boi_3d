"""Mô phỏng xáo bài thật từ một hạt giống.

Không phải "chọn đại 3 số ngẫu nhiên". Ta dựng lại đúng động tác của một người
xáo bài:

  bộ bài mới nguyên hộp → 7-9 nhịp riffle (mô hình Gilbert-Shannon-Reeds)
  → thỉnh thoảng lật ngược nửa bộ → cắt bài → chia 3 lá trên cùng

Điểm làm nó "thật": CHIỀU XUÔI/NGƯỢC của lá KHÔNG phải tung đồng xu riêng cho
từng lá, mà sinh ra từ chính động tác lật nửa bộ bài trong lúc xáo. Kết quả
vẫn xấp xỉ 50/50 nhưng có tương quan tự nhiên giữa các lá — giống bàn tay thật.

Toàn bộ là hàm thuần: cùng seed_hex + cùng deck.json ⇒ cùng kết quả, mãi mãi.
"""

from dataclasses import dataclass
from typing import Any, Literal

from app.tarot.deck import get_deck
from app.tarot.rng import RitualRandomStream

CURRENT_ALGO_VERSION = "shuffle-v1"

# Ba vị trí trải bài, khớp với POSITIONS ở frontend.
POSITIONS: tuple[str, str, str] = ("Quá khứ", "Hiện tại", "Tương lai")

Orientation = Literal["upright", "reversed"]


@dataclass(frozen=True)
class DrawnCard:
    position: str
    card_id: str
    orientation: Orientation

    def to_dict(self) -> dict[str, str]:
        return {
            "position": self.position,
            "card_id": self.card_id,
            "orientation": self.orientation,
        }


def _binomial_half(rng: RitualRandomStream, n: int) -> int:
    """k ~ Binomial(n, 1/2) — đếm n lần tung đồng xu.

    Đây chính là phân phối điểm cắt tay khi người ta bổ đôi bộ bài: hay rơi
    vào giữa, hiếm khi lệch hẳn về một đầu.
    """
    k = 0
    for _ in range(n):
        k += rng.bit()
    return k


def _riffle(
    rng: RitualRandomStream, deck: list[str], flipped: list[bool]
) -> tuple[list[str], list[bool], int]:
    """Một nhịp riffle theo mô hình Gilbert-Shannon-Reeds.

    Bổ đôi tại k ~ Binomial(n, 1/2), rồi thả xen kẽ: còn `a` lá ở tay trái và
    `b` lá ở tay phải thì lá rơi tiếp theo đến từ tay trái với xác suất
    a/(a+b). Đây là mô hình chuẩn của xáo bài kiểu Mỹ.
    """
    n = len(deck)
    k = _binomial_half(rng, n)

    left, trai_lat = deck[:k], flipped[:k]
    right, phai_lat = deck[k:], flipped[k:]

    result: list[str] = []
    ra_lat: list[bool] = []
    i = j = 0
    while i < len(left) or j < len(right):
        a = len(left) - i
        b = len(right) - j
        if b == 0 or (a > 0 and rng.rand_below(a + b) < a):
            result.append(left[i])
            ra_lat.append(trai_lat[i])
            i += 1
        else:
            result.append(right[j])
            ra_lat.append(phai_lat[j])
            j += 1
    return result, ra_lat, k


def _cut_deck(rng: RitualRandomStream, deck: list[str], flipped: list[bool]) -> tuple[list[str], list[bool], int]:
    """Cắt bài: nhấc một xấp trên cùng đặt xuống dưới."""
    n = len(deck)
    k = 1 + rng.rand_below(n - 1)
    return deck[k:] + deck[:k], flipped[k:] + flipped[:k], k


def _flip_right_half(
    deck: list[str], flipped: list[bool], k: int
) -> tuple[list[str], list[bool]]:
    """Xoay ngược nửa bên phải 180 độ, đúng như khi cầm nửa bộ bài quay tay.

    Đảo THỨ TỰ của nửa đó và đảo cờ chiều của từng lá trong nửa đó.
    """
    left, trai_lat = deck[:k], flipped[:k]
    right, phai_lat = deck[k:], flipped[k:]
    phai_nguoc = list(reversed(right))
    phai_lat_nguoc = [not x for x in reversed(phai_lat)]
    return left + phai_nguoc, trai_lat + phai_lat_nguoc


def draw_from_seed(
    seed_hex: str, algo_version: str = CURRENT_ALGO_VERSION
) -> tuple[list[DrawnCard], dict[str, Any]]:
    """Bốc 3 lá từ hạt giống. Hàm THUẦN — cùng đầu vào luôn cho cùng đầu result.

    Trả về (3 lá, nhật ký xáo bài để kể chuyện nghi lễ).
    """
    if algo_version != CURRENT_ALGO_VERSION:
        raise ValueError(f"Không hỗ trợ thuật toán “{algo_version}”.")

    rng = RitualRandomStream(bytes.fromhex(seed_hex))

    # Bộ bài mới bóc hộp: 22 Ẩn Chính rồi tới wands/cups/swords/pentacles.
    deck = [c["id"] for c in get_deck().cards]
    flipped = [False] * len(deck)

    # Bayer-Diaconis: 7 nhịp riffle đủ làm ngẫu nhiên bộ 52 lá; 78 lá cần ~8.
    riffle_count = 7 + rng.rand_below(3)
    cut_points: list[int] = []
    flip_count = 0

    for _ in range(riffle_count):
        # Trước mỗi nhịp, có thể xoay ngược nửa bộ — đây là nguồn duy nhất sinh
        # ra lá ngược, và là lý do chiều lá có tương quan tự nhiên.
        if rng.bit():
            k = _binomial_half(rng, len(deck))
            deck, flipped = _flip_right_half(deck, flipped, k)
            flip_count += 1

        deck, flipped, k = _riffle(rng, deck, flipped)
        cut_points.append(k)

    # Cắt bài, thêm một nhịp riffle rồi cắt lần cuối — như lúc chuẩn bị trải.
    deck, flipped, cut_k = _cut_deck(rng, deck, flipped)
    cut_points.append(cut_k)
    deck, flipped, k = _riffle(rng, deck, flipped)
    cut_points.append(k)
    deck, flipped, cut_k2 = _cut_deck(rng, deck, flipped)
    cut_points.append(cut_k2)

    cards = [
        DrawnCard(
            position=POSITIONS[i],
            card_id=deck[i],
            orientation="reversed" if flipped[i] else "upright",
        )
        for i in range(3)
    ]

    shuffle_log = {
        "riffle_count": riffle_count,
        "half_flip_count": flip_count,
        "cut_points": cut_points,
        "final_cut_point": cut_k2,
        "total_cards": len(deck),
    }
    return cards, shuffle_log
