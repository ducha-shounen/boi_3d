"""Dòng số ngẫu nhiên tất định, sinh từ một hạt giống.

KHÔNG dùng `random.Random`: đó là Mersenne Twister và CPython không cam kết
giữ nguyên hành vi vĩnh viễn giữa các phiên bản. Một lượt bốc bài phải tái lập
được sau nhiều năm, nên ta tự dựng dòng số trên hàm băm SHAKE-256 — thuật toán
chuẩn hoá, ổn định tuyệt đối.
"""

import hashlib


class RitualRandomStream:
    """Sinh byte tất định từ seed bằng SHAKE-256, lấy theo từng khối."""

    BLOCK_SIZE = 1024  # số byte lấy mỗi lần gọi shake

    def __init__(self, seed: bytes) -> None:
        self._seed = seed
        self._counter = 0
        self._buffer = b""
        self._position = 0

    def _refill(self) -> None:
        # shake_256(seed || counter) — counter cố định 8 byte big-endian.
        h = hashlib.shake_256(self._seed + self._counter.to_bytes(8, "big"))
        self._buffer = h.digest(self.BLOCK_SIZE)
        self._position = 0
        self._counter += 1

    def get_bytes(self, n: int) -> bytes:
        result = bytearray()
        while len(result) < n:
            if self._position >= len(self._buffer):
                self._refill()
            remaining = n - len(result)
            chunk = self._buffer[self._position : self._position + remaining]
            result.extend(chunk)
            self._position += len(chunk)
        return bytes(result)

    def bit(self) -> int:
        """Một bit 0/1 — dùng làm 'tung đồng xu'."""
        return self.get_bytes(1)[0] & 1

    def rand_below(self, n: int) -> int:
        """Số nguyên đều trong [0, n), dùng rejection sampling nên không lệch.

        Cách làm ngây thơ `byte % n` sẽ khiến các giá trị nhỏ result nhiều hơn
        (modulo bias). Ở đây ta loại bỏ phần dư không chia hết.
        """
        if n <= 0:
            raise ValueError("n phải > 0")
        if n == 1:
            return 0

        byte_count = max(1, ((n - 1).bit_length() + 7) // 8)
        limit = (256**byte_count // n) * n
        while True:
            x = int.from_bytes(self.get_bytes(byte_count), "big")
            if x < limit:
                return x % n
