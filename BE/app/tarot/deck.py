"""Nạp deck.json — bộ bài 78 lá do frontend xuất ra.

Nguồn sự thật là astra-tarot/src/data/cards.ts; file JSON được sinh bằng
`npm run export-deck`. Ở đây chỉ đọc, cache và tra cứu.
"""

import json
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

DECK_PATH = Path(__file__).resolve().parent.parent / "data" / "deck.json"


@dataclass(frozen=True)
class Deck:
    hash: str
    deck_version: str
    suits: dict[str, dict[str, str]]
    cards: list[dict[str, Any]]
    theo_id: dict[str, dict[str, Any]]

    def lay(self, card_id: str) -> dict[str, Any] | None:
        return self.theo_id.get(card_id)


@lru_cache(maxsize=1)
def lay_deck() -> Deck:
    if not DECK_PATH.exists():
        raise RuntimeError(
            f"Không tìm thấy {DECK_PATH}. Chạy `npm run export-deck` trong astra-tarot/."
        )
    du_lieu = json.loads(DECK_PATH.read_text(encoding="utf-8"))
    cards = du_lieu["cards"]
    if len(cards) != 78:
        raise RuntimeError(f"deck.json phải có 78 lá, đang có {len(cards)}.")
    return Deck(
        hash=du_lieu["hash"],
        deck_version=du_lieu.get("deck_version", "1"),
        suits=du_lieu["suits"],
        cards=cards,
        theo_id={c["id"]: c for c in cards},
    )
