# ASTRA — Sổ tay render 78 lá

Ảnh chỉ là **phần minh hoạ trung tâm**. Khung foil, tên lá, số La Mã do app tự
vẽ — nên ảnh **không được có chữ, viền hay khung lá bài**.

> ⚠️ **Bài học từ lần render đầu:** prompt cũ dùng cụm "cosmic tarot card
> illustration" khiến model vẽ nguyên một lá bài có khung vàng, chồng lên khung
> của app. Prompt mới đã bỏ hẳn chữ "card" và mô tả **khẳng định** ("tràn viền,
> chạm cả bốn mép") thay vì phủ định ("NO border frame") — vì model ảnh xử lý
> phủ định rất kém, nhắc tới "border" là nó càng vẽ border.

## Quy trình (Gemini)

1. **Sinh 1 ảnh Style reference** bằng prompt ở mục dưới. Render vài lần, chọn
   ảnh ưng nhất. Đây là thứ quyết định 78 lá có cùng tông hay không.
2. Lưu ảnh đó thành `docs/style-ref.png`.
3. Với mỗi lá: **đính kèm `style-ref.png`** vào Gemini + dán prompt
   *"Gemini + ảnh tham chiếu"* của lá đó.
4. Tải ảnh về, đặt tên **chứa `id`** của lá, bỏ vào thư mục `incoming/`.
5. Chạy `npm run import-cards` → tự cắt 2:3, chuyển `.webp`, đẩy vào
   `public/cards/`.

> Làm **1 lá trước** (gợi ý: The High Priestess), import rồi mở app xem thử.
> Ưng rồi mới làm loạt — tránh render 22 lá xong mới phát hiện lệch khung.

> Sau đó ưu tiên **22 Ẩn Chính**. 56 lá Ẩn Phụ trừu tượng hơn, để placeholder
> procedural vẫn ổn.

## Khung ảnh

- Tỉ lệ **2:3 dọc** (ô ảnh trong app là 744×1192 px).
- Ảnh vuông vẫn dùng được — script cắt "cover" về giữa.
- Nền tối/vũ trụ để hoà liền; rìa ảnh sẽ được feather mờ dần nên **đừng để chi
  tiết quan trọng sát mép**.

---

## BƯỚC 1 — Ảnh Style reference (làm một lần, dùng cho cả bộ)

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a crescent moon above still dark water, with one small constellation traced in gold above it. No people, no figures, no faces.
```

Chọn xong lưu thành `docs/style-ref.png`.

> **Vì sao chủ thể là trăng/nước chứ không phải nhân vật?** Ảnh style-ref chỉ
> dùng để khoá *bảng màu, chất nét vàng, độ tiết chế, độ tối của rìa* — chủ thể
> của nó không đi vào 78 lá. Nhưng nếu style-ref có nhân vật, Gemini hay lôi
> hình bóng người đó sang lá khác (nhiễm chủ thể) dù bạn tả chủ thể khác hẳn.
> Chủ thể phi nhân dạng loại bỏ rủi ro đó.

**Kiểm tra trước khi chốt — 4 điểm:**

1. Tràn viền, **không** khung vàng, **không** hoạ tiết ở 4 góc. App đã tự vẽ
   khung foil có cuộn góc rồi; ảnh có viền nữa là chồng hai lớp.
2. **Mép ảnh tối và trống**, tối dần về gần đen. Đây là điều kiện để app làm mờ
   rìa cho ảnh tan vào nền — mép sáng/dày chi tiết sẽ lộ đường cắt.
3. **Tiết chế**, có khoảng nghỉ mắt. Ảnh dày đặc chi tiết sẽ đánh nhau với hoạ
   tiết trên khung app, và 78 lá sẽ bị bệt như nhau.
4. Một chủ thể rõ ràng ở giữa, không có chữ.

---

## Các khối dùng chung

### Ràng buộc bố cục (đã nhúng sẵn trong mọi prompt bên dưới)

```text
Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.
```

### Mô tả phong cách (chỉ dùng khi KHÔNG đính kèm ảnh tham chiếu)

```text
Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.
```

### Negative prompt

**Gemini không có ô này — bỏ qua.** Chỉ dán vào Stable Diffusion / ComfyUI.
Midjourney thì dùng `--no border, frame, card, text`.

```text
border, frame, card, tarot card, card edges, matting, margin, panel, corner ornament, ornamental border, edge decoration, busy, cluttered, dense pattern, intricate background, text, letters, typography, watermark, signature, low quality, blurry, deformed
```

---

## Tiến độ: 78/78 lá đã có ảnh

---

# Ẩn Chính (22 lá) — ưu tiên làm trước

## [x] The Fool

**File:** `public/cards/major-00-the-fool.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a youthful traveler stepping off a cliff of stars into a glowing cosmic void.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a youthful traveler stepping off a cliff of stars into a glowing cosmic void.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a youthful traveler stepping off a cliff of stars into a glowing cosmic void.
```

</details>

## [x] The Magician

**File:** `public/cards/major-01-the-magician.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a magician with one hand to the sky one to earth, channeling starlight through cosmic tools.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a magician with one hand to the sky one to earth, channeling starlight through cosmic tools.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a magician with one hand to the sky one to earth, channeling starlight through cosmic tools.
```

</details>

## [x] The High Priestess

**File:** `public/cards/major-02-the-high-priestess.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a veiled priestess seated between two pillars beneath a great crescent moon and starfield.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a veiled priestess seated between two pillars beneath a great crescent moon and starfield.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a veiled priestess seated between two pillars beneath a great crescent moon and starfield.
```

</details>

## [x] The Empress

**File:** `public/cards/major-03-the-empress.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a serene celestial mother crowned with stars amid a blooming rose nebula.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a serene celestial mother crowned with stars amid a blooming rose nebula.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a serene celestial mother crowned with stars amid a blooming rose nebula.
```

</details>

## [x] The Emperor

**File:** `public/cards/major-04-the-emperor.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a stern cosmic ruler on a throne of ringed planets and geometric order.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a stern cosmic ruler on a throne of ringed planets and geometric order.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a stern cosmic ruler on a throne of ringed planets and geometric order.
```

</details>

## [x] The Hierophant

**File:** `public/cards/major-05-the-hierophant.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a radiant sage bestowing sacred knowledge, keys and a sunburst halo above two seekers.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a radiant sage bestowing sacred knowledge, keys and a sunburst halo above two seekers.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a radiant sage bestowing sacred knowledge, keys and a sunburst halo above two seekers.
```

</details>

## [x] The Lovers

**File:** `public/cards/major-06-the-lovers.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: two figures joined beneath a guardian angel formed of twin stars and intertwined light.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: two figures joined beneath a guardian angel formed of twin stars and intertwined light.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: two figures joined beneath a guardian angel formed of twin stars and intertwined light.
```

</details>

## [x] The Chariot

**File:** `public/cards/major-07-the-chariot.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a warrior riding a chariot pulled by two comet-steeds across a star ocean.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a warrior riding a chariot pulled by two comet-steeds across a star ocean.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a warrior riding a chariot pulled by two comet-steeds across a star ocean.
```

</details>

## [x] Strength

**File:** `public/cards/major-08-strength.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a calm figure gently closing the jaws of a cosmic lion, an infinity of stars overhead.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a calm figure gently closing the jaws of a cosmic lion, an infinity of stars overhead.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a calm figure gently closing the jaws of a cosmic lion, an infinity of stars overhead.
```

</details>

## [x] The Hermit

**File:** `public/cards/major-09-the-hermit.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a hooded hermit on a dark peak holding a lantern that contains a single bright star.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a hooded hermit on a dark peak holding a lantern that contains a single bright star.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a hooded hermit on a dark peak holding a lantern that contains a single bright star.
```

</details>

## [x] Wheel of Fortune

**File:** `public/cards/major-10-wheel-of-fortune.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a great spiral galaxy as a wheel of fortune ringed with zodiac glyphs.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a great spiral galaxy as a wheel of fortune ringed with zodiac glyphs.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a great spiral galaxy as a wheel of fortune ringed with zodiac glyphs.
```

</details>

## [x] Justice

**File:** `public/cards/major-11-justice.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a poised figure holding cosmic scales and a sword, a constellation of libra behind.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a poised figure holding cosmic scales and a sword, a constellation of libra behind.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a poised figure holding cosmic scales and a sword, a constellation of libra behind.
```

</details>

## [x] The Hanged Man

**File:** `public/cards/major-12-the-hanged-man.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a figure suspended upside down within a glowing solar eclipse halo, serene.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a figure suspended upside down within a glowing solar eclipse halo, serene.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a figure suspended upside down within a glowing solar eclipse halo, serene.
```

</details>

## [x] Death

**File:** `public/cards/major-13-death.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a spectral rider beneath a black-sun eclipse, roses and stars blooming in its wake.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a spectral rider beneath a black-sun eclipse, roses and stars blooming in its wake.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a spectral rider beneath a black-sun eclipse, roses and stars blooming in its wake.
```

</details>

## [x] Temperance

**File:** `public/cards/major-14-temperance.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: an angel pouring luminous stardust between two chalices across a soft nebula.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: an angel pouring luminous stardust between two chalices across a soft nebula.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: an angel pouring luminous stardust between two chalices across a soft nebula.
```

</details>

## [x] The Devil

**File:** `public/cards/major-15-the-devil.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a horned shadow entity above two chained figures, a devouring black hole behind.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a horned shadow entity above two chained figures, a devouring black hole behind.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a horned shadow entity above two chained figures, a devouring black hole behind.
```

</details>

## [x] The Tower

**File:** `public/cards/major-16-the-tower.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a tower struck by cosmic lightning, figures falling into a starlit abyss.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a tower struck by cosmic lightning, figures falling into a starlit abyss.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a tower struck by cosmic lightning, figures falling into a starlit abyss.
```

</details>

## [x] The Star

**File:** `public/cards/major-17-the-star.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a figure kneeling by cosmic water pouring starlight, one great eight-pointed star above.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a figure kneeling by cosmic water pouring starlight, one great eight-pointed star above.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a figure kneeling by cosmic water pouring starlight, one great eight-pointed star above.
```

</details>

## [x] The Moon

**File:** `public/cards/major-18-the-moon.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a full moon with a serene face over a starlit path between two towers, a wolf and a hound.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a full moon with a serene face over a starlit path between two towers, a wolf and a hound.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a full moon with a serene face over a starlit path between two towers, a wolf and a hound.
```

</details>

## [x] The Sun

**File:** `public/cards/major-19-the-sun.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a radiant smiling sun over a child on a white horse amid golden sunflowers of light.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a radiant smiling sun over a child on a white horse amid golden sunflowers of light.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a radiant smiling sun over a child on a white horse amid golden sunflowers of light.
```

</details>

## [x] Judgement

**File:** `public/cards/major-20-judgement.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: figures rising with arms open toward a great trumpeting star breaking the cosmic dawn.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: figures rising with arms open toward a great trumpeting star breaking the cosmic dawn.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: figures rising with arms open toward a great trumpeting star breaking the cosmic dawn.
```

</details>

## [x] The World

**File:** `public/cards/major-21-the-world.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a dancer within a laurel wreath of galaxies, four zodiac beasts at the corners of the cosmos.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a dancer within a laurel wreath of galaxies, four zodiac beasts at the corners of the cosmos.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a dancer within a laurel wreath of galaxies, four zodiac beasts at the corners of the cosmos.
```

</details>

---

# Wands · Lửa (14 lá)

## [x] Ace of Wands

**File:** `public/cards/wands-01.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a single blazing comet-staff igniting with the first spark of creation, one fiery wand alone in the dark cosmos.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a single blazing comet-staff igniting with the first spark of creation, one fiery wand alone in the dark cosmos.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a single blazing comet-staff igniting with the first spark of creation, one fiery wand alone in the dark cosmos.
```

</details>

## [x] Two of Wands

**File:** `public/cards/wands-02.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a figure holding exactly two flaming comet-staffs upright, gazing across a starlit void while planning a bold journey.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a figure holding exactly two flaming comet-staffs upright, gazing across a starlit void while planning a bold journey.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a figure holding exactly two flaming comet-staffs upright, gazing across a starlit void while planning a bold journey.
```

</details>

## [x] Three of Wands

**File:** `public/cards/wands-03.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a figure on a cliff of stars beside exactly three burning comet-staffs, watching distant galaxies and awaiting expansion.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a figure on a cliff of stars beside exactly three burning comet-staffs, watching distant galaxies and awaiting expansion.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a figure on a cliff of stars beside exactly three burning comet-staffs, watching distant galaxies and awaiting expansion.
```

</details>

## [x] Four of Wands

**File:** `public/cards/wands-04.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: exactly four flaming comet-staffs standing as a celebratory gateway garlanded with sparks of starlight.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: exactly four flaming comet-staffs standing as a celebratory gateway garlanded with sparks of starlight.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: exactly four flaming comet-staffs standing as a celebratory gateway garlanded with sparks of starlight.
```

</details>

## [x] Five of Wands

**File:** `public/cards/wands-05.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: exactly five comet-staffs clashing and crossing in a fiery mock-struggle of sparks against the cosmic dark.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: exactly five comet-staffs clashing and crossing in a fiery mock-struggle of sparks against the cosmic dark.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: exactly five comet-staffs clashing and crossing in a fiery mock-struggle of sparks against the cosmic dark.
```

</details>

## [x] Six of Wands

**File:** `public/cards/wands-06.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a triumphant rider lifting one laurel-crowned comet-staff, five more flaming staffs raised behind in a victory procession — six in all.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a triumphant rider lifting one laurel-crowned comet-staff, five more flaming staffs raised behind in a victory procession — six in all.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a triumphant rider lifting one laurel-crowned comet-staff, five more flaming staffs raised behind in a victory procession — six in all.
```

</details>

## [x] Seven of Wands

**File:** `public/cards/wands-07.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a lone figure on high ground defending with one comet-staff against six flaming staffs rising from below — seven blazing wands.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a lone figure on high ground defending with one comet-staff against six flaming staffs rising from below — seven blazing wands.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a lone figure on high ground defending with one comet-staff against six flaming staffs rising from below — seven blazing wands.
```

</details>

## [x] Eight of Wands

**File:** `public/cards/wands-08.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: exactly eight flaming comet-staffs streaking in parallel through the starfield like swift meteors toward a distant goal.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: exactly eight flaming comet-staffs streaking in parallel through the starfield like swift meteors toward a distant goal.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: exactly eight flaming comet-staffs streaking in parallel through the starfield like swift meteors toward a distant goal.
```

</details>

## [x] Nine of Wands

**File:** `public/cards/wands-09.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a weary but resolute figure leaning on one comet-staff with eight more flaming staffs standing guard behind — nine in all.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a weary but resolute figure leaning on one comet-staff with eight more flaming staffs standing guard behind — nine in all.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a weary but resolute figure leaning on one comet-staff with eight more flaming staffs standing guard behind — nine in all.
```

</details>

## [x] Ten of Wands

**File:** `public/cards/wands-10.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a bent figure carrying a heavy bundle of exactly ten flaming comet-staffs across a dark starlit plain.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a bent figure carrying a heavy bundle of exactly ten flaming comet-staffs across a dark starlit plain.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a bent figure carrying a heavy bundle of exactly ten flaming comet-staffs across a dark starlit plain.
```

</details>

## [x] Page of Wands

**File:** `public/cards/wands-11.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a curious youth holding a single sprouting comet-staff, gazing up at its flame in the cosmic night.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a curious youth holding a single sprouting comet-staff, gazing up at its flame in the cosmic night.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a curious youth holding a single sprouting comet-staff, gazing up at its flame in the cosmic night.
```

</details>

## [x] Knight of Wands

**File:** `public/cards/wands-12.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: an armored rider charging on a fiery comet-steed, brandishing a single blazing staff of starfire.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: an armored rider charging on a fiery comet-steed, brandishing a single blazing staff of starfire.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: an armored rider charging on a fiery comet-steed, brandishing a single blazing staff of starfire.
```

</details>

## [x] Queen of Wands

**File:** `public/cards/wands-13.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a confident celestial queen enthroned with a single flowering comet-staff, a small starry cat at her feet.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a confident celestial queen enthroned with a single flowering comet-staff, a small starry cat at her feet.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a confident celestial queen enthroned with a single flowering comet-staff, a small starry cat at her feet.
```

</details>

## [x] King of Wands

**File:** `public/cards/wands-14.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a commanding celestial king enthroned with a single blazing comet-staff, embers of galaxies swirling around his throne.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a commanding celestial king enthroned with a single blazing comet-staff, embers of galaxies swirling around his throne.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a commanding celestial king enthroned with a single blazing comet-staff, embers of galaxies swirling around his throne.
```

</details>

---

# Cups · Nước (14 lá)

## [x] Ace of Cups

**File:** `public/cards/cups-01.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a single luminous chalice overflowing with a fountain of starlight and nebula mist, one radiant cup alone in the dark cosmos.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a single luminous chalice overflowing with a fountain of starlight and nebula mist, one radiant cup alone in the dark cosmos.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a single luminous chalice overflowing with a fountain of starlight and nebula mist, one radiant cup alone in the dark cosmos.
```

</details>

## [x] Two of Cups

**File:** `public/cards/cups-02.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: exactly two glowing chalices facing each other, twin ribbons of nebula light arcing between them in a shared vow.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: exactly two glowing chalices facing each other, twin ribbons of nebula light arcing between them in a shared vow.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: exactly two glowing chalices facing each other, twin ribbons of nebula light arcing between them in a shared vow.
```

</details>

## [x] Three of Cups

**File:** `public/cards/cups-03.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: exactly three star-filled chalices lifted together in a triangle, luminous nebula wine rising in celebration.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: exactly three star-filled chalices lifted together in a triangle, luminous nebula wine rising in celebration.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: exactly three star-filled chalices lifted together in a triangle, luminous nebula wine rising in celebration.
```

</details>

## [x] Four of Cups

**File:** `public/cards/cups-04.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a still figure gazing at three dim chalices of fading starlight while a fourth glowing chalice is offered from a drifting cosmic cloud.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a still figure gazing at three dim chalices of fading starlight while a fourth glowing chalice is offered from a drifting cosmic cloud.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a still figure gazing at three dim chalices of fading starlight while a fourth glowing chalice is offered from a drifting cosmic cloud.
```

</details>

## [x] Five of Cups

**File:** `public/cards/cups-05.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: exactly five chalices beneath a cold starfield, three toppled and spilling dying stardust, two still standing full of quiet light.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: exactly five chalices beneath a cold starfield, three toppled and spilling dying stardust, two still standing full of quiet light.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: exactly five chalices beneath a cold starfield, three toppled and spilling dying stardust, two still standing full of quiet light.
```

</details>

## [x] Six of Cups

**File:** `public/cards/cups-06.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: exactly six softly glowing chalices, each blooming with a small star-flower, wrapped in a warm nostalgic nebula haze.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: exactly six softly glowing chalices, each blooming with a small star-flower, wrapped in a warm nostalgic nebula haze.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: exactly six softly glowing chalices, each blooming with a small star-flower, wrapped in a warm nostalgic nebula haze.
```

</details>

## [x] Seven of Cups

**File:** `public/cards/cups-07.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: exactly seven chalices floating in swirling nebula mist, each holding a different glowing vision — a star, a crown, a serpent of light.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: exactly seven chalices floating in swirling nebula mist, each holding a different glowing vision — a star, a crown, a serpent of light.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: exactly seven chalices floating in swirling nebula mist, each holding a different glowing vision — a star, a crown, a serpent of light.
```

</details>

## [x] Eight of Cups

**File:** `public/cards/cups-08.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a lone figure walking away toward the deep cosmos under twin moons, leaving eight dimming chalices arranged behind them.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a lone figure walking away toward the deep cosmos under twin moons, leaving eight dimming chalices arranged behind them.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a lone figure walking away toward the deep cosmos under twin moons, leaving eight dimming chalices arranged behind them.
```

</details>

## [x] Nine of Cups

**File:** `public/cards/cups-09.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: exactly nine golden chalices set in a proud satisfied arc of starlight against the cosmic dark.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: exactly nine golden chalices set in a proud satisfied arc of starlight against the cosmic dark.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: exactly nine golden chalices set in a proud satisfied arc of starlight against the cosmic dark.
```

</details>

## [x] Ten of Cups

**File:** `public/cards/cups-10.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: exactly ten chalices arched like a rainbow of nebula light across a peaceful starlit horizon.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: exactly ten chalices arched like a rainbow of nebula light across a peaceful starlit horizon.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: exactly ten chalices arched like a rainbow of nebula light across a peaceful starlit horizon.
```

</details>

## [x] Page of Cups

**File:** `public/cards/cups-11.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a youthful dreamer cradling a single chalice from which a luminous star-fish leaps, curious and gentle in the cosmic night.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a youthful dreamer cradling a single chalice from which a luminous star-fish leaps, curious and gentle in the cosmic night.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a youthful dreamer cradling a single chalice from which a luminous star-fish leaps, curious and gentle in the cosmic night.
```

</details>

## [x] Knight of Cups

**File:** `public/cards/cups-12.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a graceful rider on a pale comet-steed advancing slowly, offering forward a single glowing chalice of nebula light.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a graceful rider on a pale comet-steed advancing slowly, offering forward a single glowing chalice of nebula light.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a graceful rider on a pale comet-steed advancing slowly, offering forward a single glowing chalice of nebula light.
```

</details>

## [x] Queen of Cups

**File:** `public/cards/cups-13.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a serene celestial queen enthroned at the edge of a cosmic sea, cradling one ornate chalice brimming with swirling nebula light.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a serene celestial queen enthroned at the edge of a cosmic sea, cradling one ornate chalice brimming with swirling nebula light.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a serene celestial queen enthroned at the edge of a cosmic sea, cradling one ornate chalice brimming with swirling nebula light.
```

</details>

## [x] King of Cups

**File:** `public/cards/cups-14.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a composed celestial king enthroned upon a turbulent star-ocean, holding one steady chalice of calm glowing light.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a composed celestial king enthroned upon a turbulent star-ocean, holding one steady chalice of calm glowing light.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a composed celestial king enthroned upon a turbulent star-ocean, holding one steady chalice of calm glowing light.
```

</details>

---

# Swords · Khí (14 lá)

## [x] Ace of Swords

**File:** `public/cards/swords-01.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a single upright sword of pure starlight crowned with a constellation, piercing the cosmic dark — one blade of clarity.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a single upright sword of pure starlight crowned with a constellation, piercing the cosmic dark — one blade of clarity.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a single upright sword of pure starlight crowned with a constellation, piercing the cosmic dark — one blade of clarity.
```

</details>

## [x] Two of Swords

**File:** `public/cards/swords-02.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a blindfolded figure holding exactly two crossed swords of starlight in tense balance beneath a crescent moon.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a blindfolded figure holding exactly two crossed swords of starlight in tense balance beneath a crescent moon.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a blindfolded figure holding exactly two crossed swords of starlight in tense balance beneath a crescent moon.
```

</details>

## [x] Three of Swords

**File:** `public/cards/swords-03.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: exactly three constellation-swords piercing a single glowing heart-nebula as a sorrowful rain of stardust falls.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: exactly three constellation-swords piercing a single glowing heart-nebula as a sorrowful rain of stardust falls.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: exactly three constellation-swords piercing a single glowing heart-nebula as a sorrowful rain of stardust falls.
```

</details>

## [x] Four of Swords

**File:** `public/cards/swords-04.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a reclining figure in serene rest, three constellation-swords hovering above and one lying beneath — four blades of stillness.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a reclining figure in serene rest, three constellation-swords hovering above and one lying beneath — four blades of stillness.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a reclining figure in serene rest, three constellation-swords hovering above and one lying beneath — four blades of stillness.
```

</details>

## [x] Five of Swords

**File:** `public/cards/swords-05.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a figure gathering exactly five swords of starlight after a conflict while two defeated figures walk away under a stormy starfield.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a figure gathering exactly five swords of starlight after a conflict while two defeated figures walk away under a stormy starfield.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a figure gathering exactly five swords of starlight after a conflict while two defeated figures walk away under a stormy starfield.
```

</details>

## [x] Six of Swords

**File:** `public/cards/swords-06.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a quiet ferry gliding across a cosmic sea toward calmer stars, carrying exactly six upright swords of starlight.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a quiet ferry gliding across a cosmic sea toward calmer stars, carrying exactly six upright swords of starlight.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a quiet ferry gliding across a cosmic sea toward calmer stars, carrying exactly six upright swords of starlight.
```

</details>

## [x] Seven of Swords

**File:** `public/cards/swords-07.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a figure slipping away carrying five constellation-swords while two remain planted behind — seven blades of stealth.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a figure slipping away carrying five constellation-swords while two remain planted behind — seven blades of stealth.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a figure slipping away carrying five constellation-swords while two remain planted behind — seven blades of stealth.
```

</details>

## [x] Eight of Swords

**File:** `public/cards/swords-08.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a bound and blindfolded figure surrounded by exactly eight upright swords of starlight forming a cage of stars.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a bound and blindfolded figure surrounded by exactly eight upright swords of starlight forming a cage of stars.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a bound and blindfolded figure surrounded by exactly eight upright swords of starlight forming a cage of stars.
```

</details>

## [x] Nine of Swords

**File:** `public/cards/swords-09.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a figure sitting up in despair beneath exactly nine constellation-swords hanging in the dark cosmic night.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a figure sitting up in despair beneath exactly nine constellation-swords hanging in the dark cosmic night.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a figure sitting up in despair beneath exactly nine constellation-swords hanging in the dark cosmic night.
```

</details>

## [x] Ten of Swords

**File:** `public/cards/swords-10.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a fallen figure beneath exactly ten constellation-swords piercing downward, dawn’s first starlight breaking on the horizon.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a fallen figure beneath exactly ten constellation-swords piercing downward, dawn’s first starlight breaking on the horizon.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a fallen figure beneath exactly ten constellation-swords piercing downward, dawn’s first starlight breaking on the horizon.
```

</details>

## [x] Page of Swords

**File:** `public/cards/swords-11.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: an alert youth wielding a single sword of starlight, stardust wind in their hair against a turbulent sky.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: an alert youth wielding a single sword of starlight, stardust wind in their hair against a turbulent sky.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: an alert youth wielding a single sword of starlight, stardust wind in their hair against a turbulent sky.
```

</details>

## [x] Knight of Swords

**File:** `public/cards/swords-12.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a fierce rider charging headlong on a storm-steed, thrusting a single blade of starlight through rushing nebula wind.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a fierce rider charging headlong on a storm-steed, thrusting a single blade of starlight through rushing nebula wind.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a fierce rider charging headlong on a storm-steed, thrusting a single blade of starlight through rushing nebula wind.
```

</details>

## [x] Queen of Swords

**File:** `public/cards/swords-13.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a discerning celestial queen enthroned holding a single upright sword of starlight, clear-eyed above the clouds of the cosmos.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a discerning celestial queen enthroned holding a single upright sword of starlight, clear-eyed above the clouds of the cosmos.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a discerning celestial queen enthroned holding a single upright sword of starlight, clear-eyed above the clouds of the cosmos.
```

</details>

## [x] King of Swords

**File:** `public/cards/swords-14.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: an authoritative celestial king enthroned holding a single upright sword of starlight, constellations of judgment behind him.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: an authoritative celestial king enthroned holding a single upright sword of starlight, constellations of judgment behind him.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: an authoritative celestial king enthroned holding a single upright sword of starlight, constellations of judgment behind him.
```

</details>

---

# Pentacles · Đất (14 lá)

## [x] Ace of Pentacles

**File:** `public/cards/pentacles-01.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a single radiant ringed golden planet engraved with a five-pointed star, offered from a cosmic cloud — one coin of opportunity.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a single radiant ringed golden planet engraved with a five-pointed star, offered from a cosmic cloud — one coin of opportunity.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a single radiant ringed golden planet engraved with a five-pointed star, offered from a cosmic cloud — one coin of opportunity.
```

</details>

## [x] Two of Pentacles

**File:** `public/cards/pentacles-02.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a figure juggling exactly two ringed golden planets linked by an infinity ribbon of starlight, balancing amid drifting nebula.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a figure juggling exactly two ringed golden planets linked by an infinity ribbon of starlight, balancing amid drifting nebula.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a figure juggling exactly two ringed golden planets linked by an infinity ribbon of starlight, balancing amid drifting nebula.
```

</details>

## [x] Three of Pentacles

**File:** `public/cards/pentacles-03.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: an artisan shaping a great cosmic archway set with exactly three golden ringed planets, admired by two onlookers.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: an artisan shaping a great cosmic archway set with exactly three golden ringed planets, admired by two onlookers.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: an artisan shaping a great cosmic archway set with exactly three golden ringed planets, admired by two onlookers.
```

</details>

## [x] Four of Pentacles

**File:** `public/cards/pentacles-04.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a figure clutching exactly four ringed golden planets tightly — one crowning the head, two beneath the feet, one held to the chest.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a figure clutching exactly four ringed golden planets tightly — one crowning the head, two beneath the feet, one held to the chest.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a figure clutching exactly four ringed golden planets tightly — one crowning the head, two beneath the feet, one held to the chest.
```

</details>

## [x] Five of Pentacles

**File:** `public/cards/pentacles-05.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: two weary figures passing beneath a glowing window of exactly five golden ringed planets in the cold starlit dark.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: two weary figures passing beneath a glowing window of exactly five golden ringed planets in the cold starlit dark.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: two weary figures passing beneath a glowing window of exactly five golden ringed planets in the cold starlit dark.
```

</details>

## [x] Six of Pentacles

**File:** `public/cards/pentacles-06.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a benefactor holding scales of starlight, distributing exactly six ringed golden planets to those in need.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a benefactor holding scales of starlight, distributing exactly six ringed golden planets to those in need.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a benefactor holding scales of starlight, distributing exactly six ringed golden planets to those in need.
```

</details>

## [x] Seven of Pentacles

**File:** `public/cards/pentacles-07.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a figure leaning on a tool, contemplating a cosmic vine heavy with exactly seven ripening golden ringed planets.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a figure leaning on a tool, contemplating a cosmic vine heavy with exactly seven ripening golden ringed planets.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a figure leaning on a tool, contemplating a cosmic vine heavy with exactly seven ripening golden ringed planets.
```

</details>

## [x] Eight of Pentacles

**File:** `public/cards/pentacles-08.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a diligent craftsman engraving exactly eight ringed golden planets one by one, each hung glowing in the cosmic dark.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a diligent craftsman engraving exactly eight ringed golden planets one by one, each hung glowing in the cosmic dark.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a diligent craftsman engraving exactly eight ringed golden planets one by one, each hung glowing in the cosmic dark.
```

</details>

## [x] Nine of Pentacles

**File:** `public/cards/pentacles-09.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a serene figure in a starlit garden with exactly nine ringed golden planets floating around her in quiet abundance.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a serene figure in a starlit garden with exactly nine ringed golden planets floating around her in quiet abundance.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a serene figure in a starlit garden with exactly nine ringed golden planets floating around her in quiet abundance.
```

</details>

## [x] Ten of Pentacles

**File:** `public/cards/pentacles-10.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a multigenerational family beneath an archway strewn with exactly ten ringed golden planets, a legacy of cosmic wealth.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a multigenerational family beneath an archway strewn with exactly ten ringed golden planets, a legacy of cosmic wealth.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a multigenerational family beneath an archway strewn with exactly ten ringed golden planets, a legacy of cosmic wealth.
```

</details>

## [x] Page of Pentacles

**File:** `public/cards/pentacles-11.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a studious youth gazing up at a single ringed golden planet held aloft, dreaming of growth in a fertile starfield.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a studious youth gazing up at a single ringed golden planet held aloft, dreaming of growth in a fertile starfield.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a studious youth gazing up at a single ringed golden planet held aloft, dreaming of growth in a fertile starfield.
```

</details>

## [x] Knight of Pentacles

**File:** `public/cards/pentacles-12.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a steadfast rider on a slow dark steed holding a single ringed golden planet, surveying a fertile cosmic field.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a steadfast rider on a slow dark steed holding a single ringed golden planet, surveying a fertile cosmic field.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a steadfast rider on a slow dark steed holding a single ringed golden planet, surveying a fertile cosmic field.
```

</details>

## [x] Queen of Pentacles

**File:** `public/cards/pentacles-13.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a nurturing celestial queen enthroned in a lush star-garden, cradling a single ringed golden planet.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a nurturing celestial queen enthroned in a lush star-garden, cradling a single ringed golden planet.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a nurturing celestial queen enthroned in a lush star-garden, cradling a single ringed golden planet.
```

</details>

## [x] King of Pentacles

**File:** `public/cards/pentacles-14.webp`

**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:

```text
Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Subject: a prosperous celestial king enthroned amid cosmic vines and galaxies, resting a hand on a single great ringed golden planet.
```

<details><summary>② Gemini không có ảnh tham chiếu</summary>

```text
Generate a full-bleed vertical illustration for a cosmic mystical deck.

Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery extends all the way to all four edges of the image. The artwork is a standalone illustration, not an object photographed on a surface. Do not draw any border, frame, margin, matting, panel edge, corner ornament or edge decoration — the outer edges must stay plain and undecorated. The image darkens naturally toward the edges and fades to near-black at all four edges. No text, no lettering, no watermark, no signature.

Style: ethereal cosmic mysticism, calm and restrained. One clear subject, centered, surrounded by generous dark empty space. Delicate gold line art on the subject itself, glowing against deep indigo — the gold linework belongs to the subject only, never to the edges of the image. Soft simple nebula washes in violet, teal and magenta. Only a few scattered stars. Painterly, elegant and uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet and dark. Restraint is more important than detail.

Subject: a prosperous celestial king enthroned amid cosmic vines and galaxies, resting a hand on a single great ringed golden planet.
```

</details>

<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>

```text
full-bleed vertical illustration extending to all four edges, standalone artwork, plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and restrained, one centered subject with generous dark empty space around it, delicate gold line art on the subject glowing against deep indigo, soft simple nebula washes in violet teal and magenta, a few scattered stars, painterly, elegant, uncluttered, minimal detail. Subject: a prosperous celestial king enthroned amid cosmic vines and galaxies, resting a hand on a single great ringed golden planet.
```

</details>
