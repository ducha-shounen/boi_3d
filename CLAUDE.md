# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.
Special: luôn trả lời bằng tiếng việt và comment tiếng việt

## Layout

The actual app lives in [astra-tarot/](astra-tarot/) — a Vite + React 19 + TypeScript single-page 3D tarot app rendered entirely with React Three Fiber. The repo root only holds the app folder plus loose helpers (`run_chrome.bat`, `cacert.pem`, `plan.md`). Run all `npm` commands from inside `astra-tarot/`.

## Commands

```bash
npm run dev            # Vite dev server with HMR
npm run build          # tsc -b (typecheck) then vite build
npm run lint           # oxlint
npm run prompts        # regenerate docs/ai-prompts.md (the 78-card render handbook)
npm run import-cards   # crop incoming/ images to 2:3 → .webp → public/cards/
```

There is no test runner configured. Typecheck via `npm run build` (the `tsc -b` step). Scripts run under `tsx` (`scripts/*.ts`); `scripts/gen_cards_by_AI.py` is Python/Selenium.

Comments and UI copy are in **Vietnamese** — match that when editing.

## Architecture

Everything happens inside one `<Canvas>` in [App.tsx](astra-tarot/src/App.tsx). There is no router and no global state library — App holds all state and switches between two modes:

- **`browse`** — one floating `TarotCard` + `DeckPicker` (arrow nav, flip, thumbnail grid).
- **`ritual`** — a phase machine (`idle → shuffling → dealing → reading`, plus `demo`) driving [Ritual.tsx](astra-tarot/src/components/Ritual.tsx). Shuffle completes → draw 3 distinct cards → deal them into the three past/present/future `SLOTS` → tap to reveal.

### The deck data model ([data/cards.ts](astra-tarot/src/data/cards.ts))

`CARDS` is **built procedurally** at import time by `buildDeck()` — 22 majors from the `MAJORS` table + 56 minors from `SUIT_INFO` × `RANKS` (meanings shared per rank via `RANK_MEANING`). Each card's `id` (e.g. `major-02-the-high-priestess`, `cups-01`) is the filename key for its art in `public/cards/<id>.webp`, and `motif` selects a procedural celestial fallback drawn when no image exists. To change the deck, edit these tables, not any per-card list.

### Card rendering is canvas-textured, not asset-based ([lib/textures.ts](astra-tarot/src/lib/textures.ts))

This is the heart of the project. Card faces are **generated at runtime** by drawing to 2D `<canvas>` elements that become Three.js `MeshPhysicalMaterial` texture maps. Every material builds four coordinated maps — color, emissive, metalness, roughness (front adds clearcoat) — so the gold foil frame, text, and magic circle read as real metallic foil under lighting + bloom. The app always draws its own foil frame, title, and Roman numeral; the AI image (if present) only fills the **central window** and is feathered to fade into the cosmic background. When editing `textures.ts`, keep all map variants in sync or lighting breaks.

### Central art images are optional overlays

[lib/loadCardImage.ts](astra-tarot/src/lib/loadCardImage.ts) tries `public/cards/<id>.{webp,png,jpg,jpeg}` and resolves `null` on miss. `makeFrontMaterial(card, image?)` renders the procedural `motif` when the image is absent, or feathers the image into the frame when present. [TarotCard.tsx](astra-tarot/src/components/TarotCard.tsx) shows the placeholder immediately, then swaps in the loaded image async. **Because prompts say so:** generated art must be full-bleed with dark, undecorated edges and no card frame/text — the app supplies all of that (see the header comment in [data/prompts.ts](astra-tarot/src/data/prompts.ts)).

### Shuffle choreography ([lib/shuffleMoves.ts](astra-tarot/src/lib/shuffleMoves.ts))

24 named "moves" (`bagua`, `tornado`, `galaxy`, …). Each is a pure `fn(i, n, q) → {pos, rot}` returning a **deviation from the tidy stack** as a function of that move's own progress `q ∈ [0,1]`. A `win(q) = sin²(πq)` window makes every move start and end at zero deviation, so any 4 moves (`pickMoves(4)`) chain seamlessly. `ShuffleDeck` lays them on a timeline with `GAP` rests and animates 40 stacked card meshes in a single `useFrame`. Add new moves by pushing to the `MOVES` array with a `win()`-gated `fn`.

### Geometry is shared ([lib/cardGeometry.ts](astra-tarot/src/lib/cardGeometry.ts))

`CARD_W/H/D/R` + `roundedRect`/`fixUV` define the rounded-rect extruded card shape reused by the deck and drawn cards. Note `TarotCard.tsx` currently **duplicates** these constants and helpers inline — keep the two in sync if you change dimensions.

### Animation convention

All motion runs through `useFrame` with manual lerps/easing against refs (`smootherstep`, `smoothstep`, `Math.sin` windows) — no animation library. Geometries, materials, and canvas textures are created in `useMemo` and **explicitly `.dispose()`d** on unmount/card-change; preserve that when adding meshes or materials to avoid GPU leaks.

## Generating card art

Two paths, both feeding `incoming/` then `npm run import-cards`:

1. **Manual:** `npm run prompts` writes `docs/ai-prompts.md` (per-card prompts). Paste into Gemini/SD/MJ, drop results named with the card `id` into `incoming/`, then import.
2. **Automated:** `scripts/gen_cards_by_AI.py` drives an already-running, logged-in Gemini web session via Selenium over Chrome DevTools. Start Chrome first with `run_chrome.bat` (opens `--remote-debugging-port=9223`), then `python scripts/gen_cards_by_AI.py --limit 1`. Uses `docs/style-ref.png` as a style reference attached to every card so all 78 share one look. Gemini's UI selectors are pinned near the top of the script — use `--inspect` to re-discover them when the UI changes.
