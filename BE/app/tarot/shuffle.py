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

from app.tarot.deck import lay_deck
from app.tarot.rng import DongSoNghiLe

ALGO_HIEN_TAI = "shuffle-v1"

# Ba vị trí trải bài, khớp với POSITIONS ở frontend.
VI_TRI: tuple[str, str, str] = ("Quá khứ", "Hiện tại", "Tương lai")

Orientation = Literal["upright", "reversed"]


@dataclass(frozen=True)
class LaBoc:
    position: str
    card_id: str
    orientation: Orientation

    def to_dict(self) -> dict[str, str]:
        return {
            "position": self.position,
            "card_id": self.card_id,
            "orientation": self.orientation,
        }


def _binomial_nua(rng: DongSoNghiLe, n: int) -> int:
    """k ~ Binomial(n, 1/2) — đếm n lần tung đồng xu.

    Đây chính là phân phối điểm cắt tay khi người ta bổ đôi bộ bài: hay rơi
    vào giữa, hiếm khi lệch hẳn về một đầu.
    """
    k = 0
    for _ in range(n):
        k += rng.bit()
    return k


def _riffle(
    rng: DongSoNghiLe, deck: list[str], lat: list[bool]
) -> tuple[list[str], list[bool], int]:
    """Một nhịp riffle theo mô hình Gilbert-Shannon-Reeds.

    Bổ đôi tại k ~ Binomial(n, 1/2), rồi thả xen kẽ: còn `a` lá ở tay trái và
    `b` lá ở tay phải thì lá rơi tiếp theo đến từ tay trái với xác suất
    a/(a+b). Đây là mô hình chuẩn của xáo bài kiểu Mỹ.
    """
    n = len(deck)
    k = _binomial_nua(rng, n)

    trai, trai_lat = deck[:k], lat[:k]
    phai, phai_lat = deck[k:], lat[k:]

    ra: list[str] = []
    ra_lat: list[bool] = []
    i = j = 0
    while i < len(trai) or j < len(phai):
        a = len(trai) - i
        b = len(phai) - j
        if b == 0 or (a > 0 and rng.rand_below(a + b) < a):
            ra.append(trai[i])
            ra_lat.append(trai_lat[i])
            i += 1
        else:
            ra.append(phai[j])
            ra_lat.append(phai_lat[j])
            j += 1
    return ra, ra_lat, k


def _cat_bai(rng: DongSoNghiLe, deck: list[str], lat: list[bool]) -> tuple[list[str], list[bool], int]:
    """Cắt bài: nhấc một xấp trên cùng đặt xuống dưới."""
    n = len(deck)
    k = 1 + rng.rand_below(n - 1)
    return deck[k:] + deck[:k], lat[k:] + lat[:k], k


def _lat_nua_phai(
    deck: list[str], lat: list[bool], k: int
) -> tuple[list[str], list[bool]]:
    """Xoay ngược nửa bên phải 180 độ, đúng như khi cầm nửa bộ bài quay tay.

    Đảo THỨ TỰ của nửa đó và đảo cờ chiều của từng lá trong nửa đó.
    """
    trai, trai_lat = deck[:k], lat[:k]
    phai, phai_lat = deck[k:], lat[k:]
    phai_nguoc = list(reversed(phai))
    phai_lat_nguoc = [not x for x in reversed(phai_lat)]
    return trai + phai_nguoc, trai_lat + phai_lat_nguoc


def boc_tu_hat(
    seed_hex: str, algo_version: str = ALGO_HIEN_TAI
) -> tuple[list[LaBoc], dict[str, Any]]:
    """Bốc 3 lá từ hạt giống. Hàm THUẦN — cùng đầu vào luôn cho cùng đầu ra.

    Trả về (3 lá, nhật ký xáo bài để kể chuyện nghi lễ).
    """
    if algo_version != ALGO_HIEN_TAI:
        raise ValueError(f"Không hỗ trợ thuật toán “{algo_version}”.")

    rng = DongSoNghiLe(bytes.fromhex(seed_hex))

    # Bộ bài mới bóc hộp: 22 Ẩn Chính rồi tới wands/cups/swords/pentacles.
    deck = [c["id"] for c in lay_deck().cards]
    lat = [False] * len(deck)

    # Bayer-Diaconis: 7 nhịp riffle đủ làm ngẫu nhiên bộ 52 lá; 78 lá cần ~8.
    so_nhip = 7 + rng.rand_below(3)
    diem_cat: list[int] = []
    so_lan_lat = 0

    for _ in range(so_nhip):
        # Trước mỗi nhịp, có thể xoay ngược nửa bộ — đây là nguồn duy nhất sinh
        # ra lá ngược, và là lý do chiều lá có tương quan tự nhiên.
        if rng.bit():
            k = _binomial_nua(rng, len(deck))
            deck, lat = _lat_nua_phai(deck, lat, k)
            so_lan_lat += 1

        deck, lat, k = _riffle(rng, deck, lat)
        diem_cat.append(k)

    # Cắt bài, thêm một nhịp riffle rồi cắt lần cuối — như lúc chuẩn bị trải.
    deck, lat, kc = _cat_bai(rng, deck, lat)
    diem_cat.append(kc)
    deck, lat, k = _riffle(rng, deck, lat)
    diem_cat.append(k)
    deck, lat, kc2 = _cat_bai(rng, deck, lat)
    diem_cat.append(kc2)

    la = [
        LaBoc(
            position=VI_TRI[i],
            card_id=deck[i],
            orientation="reversed" if lat[i] else "upright",
        )
        for i in range(3)
    ]

    nhat_ky = {
        "so_nhip_riffle": so_nhip,
        "so_lan_lat_nua_bo": so_lan_lat,
        "diem_cat": diem_cat,
        "diem_cat_cuoi": kc2,
        "tong_so_la": len(deck),
    }
    return la, nhat_ky
