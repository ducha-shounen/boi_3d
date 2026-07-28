import { CARDS, type Card } from './cards'

// LƯU Ý QUAN TRỌNG VỀ CÁCH VIẾT PROMPT
// Ảnh chỉ là phần MINH HOẠ TRUNG TÂM. Khung foil, tên lá, số La Mã do app tự vẽ.
// Vì vậy prompt tuyệt đối KHÔNG được nhắc tới "tarot card" — cụm đó khiến model
// vẽ nguyên một lá bài có khung viền, chồng lên khung của app.
// Cũng tránh phủ định kiểu "NO border frame": nhắc tới khái niệm nào thì model
// càng vẽ khái niệm đó. Hãy MÔ TẢ KHẲNG ĐỊNH thứ mình muốn (tràn viền, chạm mép).

// Ràng buộc bố cục — dùng chung cho mọi prompt.
// Mép ảnh phải TỐI và TRỐNG: app làm mờ dần rìa để ảnh tan vào nền vũ trụ, và
// app đã tự vẽ khung foil có cuộn góc rồi — ảnh mà có viền nữa là chồng hai lớp.
export const RULES =
  'Composition rules (strict): a full-bleed vertical 2:3 artwork whose imagery ' +
  'extends all the way to all four edges of the image. The artwork is a standalone ' +
  'illustration, not an object photographed on a surface. Do not draw any border, ' +
  'frame, margin, matting, panel edge, corner ornament or edge decoration — the ' +
  'outer edges must stay plain and undecorated. The image darkens naturally toward ' +
  'the edges and fades to near-black at all four edges. No text, no lettering, ' +
  'no watermark, no signature.'

// Mô tả phong cách — dùng khi KHÔNG đính kèm ảnh tham chiếu.
// Nhấn mạnh sự TIẾT CHẾ: một chủ thể rõ ràng, quanh nó là khoảng tối trống.
export const STYLE_BLOCK =
  'Style: ethereal cosmic mysticism, calm and restrained. One clear subject, ' +
  'centered, surrounded by generous dark empty space. Delicate gold line art on ' +
  'the subject itself, glowing against deep indigo — the gold linework belongs to ' +
  'the subject only, never to the edges of the image. Soft simple nebula washes in ' +
  'violet, teal and magenta. Only a few scattered stars. Painterly, elegant and ' +
  'uncluttered: avoid dense patterns, avoid busy detail, leave large areas quiet ' +
  'and dark. Restraint is more important than detail.'

// Bản một dòng cho Stable Diffusion / Midjourney
export const STYLE_ONELINE =
  'full-bleed vertical illustration extending to all four edges, standalone artwork, ' +
  'plain undecorated edges fading to near-black, ethereal cosmic mysticism, calm and ' +
  'restrained, one centered subject with generous dark empty space around it, ' +
  'delicate gold line art on the subject glowing against deep indigo, soft simple ' +
  'nebula washes in violet teal and magenta, a few scattered stars, painterly, ' +
  'elegant, uncluttered, minimal detail'

// Chỉ dùng được ở công cụ CÓ ô negative riêng (SD/ComfyUI). Gemini không có.
export const NEGATIVE =
  'border, frame, card, tarot card, card edges, matting, margin, panel, corner ' +
  'ornament, ornamental border, edge decoration, busy, cluttered, dense pattern, ' +
  'intricate background, text, letters, typography, watermark, signature, ' +
  'low quality, blurry, deformed'

// BƯỚC 1: sinh MỘT ảnh này trước, chọn kỹ, dùng làm ảnh tham chiếu cho cả 78 lá.
// Chủ thể cố tình PHI NHÂN DẠNG: style-ref chỉ để khoá bảng màu / chất nét / độ
// tiết chế / độ tối của rìa. Nếu style-ref có nhân vật, Gemini hay lôi hình bóng
// người đó sang các lá khác (nhiễm chủ thể) dù prompt tả chủ thể hoàn toàn khác.
export const STYLE_REF_PROMPT = `Generate a full-bleed vertical illustration for a cosmic mystical deck.

${RULES}

${STYLE_BLOCK}

Subject: a crescent moon above still dark water, with one small constellation traced in gold above it. No people, no figures, no faces.`

// Gemini + ĐÍNH KÈM ảnh tham chiếu — cách dùng chính, prompt ngắn vì phong cách
// đã do ảnh gánh.
export function geminiRefPrompt(card: Card): string {
  return `Using the attached image as the style reference, generate a NEW illustration in exactly the same art style, colour palette, line quality and rendering technique. Keep the look identical; only the subject changes.

${RULES}

Subject: ${card.aiSubject}.`
}

// Gemini KHÔNG có ảnh tham chiếu — phải tả phong cách bằng chữ.
export function geminiPrompt(card: Card): string {
  return `Generate a full-bleed vertical illustration for a cosmic mystical deck.

${RULES}

${STYLE_BLOCK}

Subject: ${card.aiSubject}.`
}

// Một dòng cho Stable Diffusion / Midjourney / công cụ text-to-image khác
export function cardPrompt(card: Card): string {
  return `${STYLE_ONELINE}. Subject: ${card.aiSubject}.`
}

export function shortSubject(card: Card): string {
  return card.aiSubject
}

export function allPrompts() {
  return CARDS.map((c) => ({
    id: c.id,
    name: c.name,
    subject: shortSubject(c),
    geminiRef: geminiRefPrompt(c),
    gemini: geminiPrompt(c),
    oneline: cardPrompt(c),
  }))
}
