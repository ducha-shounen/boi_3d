"""Dòng số ngẫu nhiên tất định, sinh từ một hạt giống.

KHÔNG dùng `random.Random`: đó là Mersenne Twister và CPython không cam kết
giữ nguyên hành vi vĩnh viễn giữa các phiên bản. Một lượt bốc bài phải tái lập
được sau nhiều năm, nên ta tự dựng dòng số trên hàm băm SHAKE-256 — thuật toán
chuẩn hoá, ổn định tuyệt đối.
"""

import hashlib


class DongSoNghiLe:
    """Sinh byte tất định từ seed bằng SHAKE-256, lấy theo từng khối."""

    KHOI = 1024  # số byte lấy mỗi lần gọi shake

    def __init__(self, seed: bytes) -> None:
        self._seed = seed
        self._counter = 0
        self._dem = b""
        self._vi_tri = 0

    def _nap(self) -> None:
        # shake_256(seed || counter) — counter cố định 8 byte big-endian.
        h = hashlib.shake_256(self._seed + self._counter.to_bytes(8, "big"))
        self._dem = h.digest(self.KHOI)
        self._vi_tri = 0
        self._counter += 1

    def lay_byte(self, n: int) -> bytes:
        ra = bytearray()
        while len(ra) < n:
            if self._vi_tri >= len(self._dem):
                self._nap()
            can = n - len(ra)
            phan = self._dem[self._vi_tri : self._vi_tri + can]
            ra.extend(phan)
            self._vi_tri += len(phan)
        return bytes(ra)

    def bit(self) -> int:
        """Một bit 0/1 — dùng làm 'tung đồng xu'."""
        return self.lay_byte(1)[0] & 1

    def rand_below(self, n: int) -> int:
        """Số nguyên đều trong [0, n), dùng rejection sampling nên không lệch.

        Cách làm ngây thơ `byte % n` sẽ khiến các giá trị nhỏ ra nhiều hơn
        (modulo bias). Ở đây ta loại bỏ phần dư không chia hết.
        """
        if n <= 0:
            raise ValueError("n phải > 0")
        if n == 1:
            return 0

        so_byte = max(1, ((n - 1).bit_length() + 7) // 8)
        gioi_han = (256**so_byte // n) * n
        while True:
            x = int.from_bytes(self.lay_byte(so_byte), "big")
            if x < gioi_han:
                return x % n
