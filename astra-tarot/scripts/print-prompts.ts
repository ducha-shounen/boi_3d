// Sinh docs/ai-prompts.md — sổ tay render thủ công cho cả 78 lá.
// Chạy: npm run prompts
import { writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CARDS, type Card } from '../src/data/cards'
import {
  geminiRefPrompt,
  geminiPrompt,
  cardPrompt,
  RULES,
  STYLE_BLOCK,
  STYLE_REF_PROMPT,
  NEGATIVE,
} from '../src/data/prompts'

const here = dirname(fileURLToPath(import.meta.url))
const out = resolve(here, '../docs/ai-prompts.md')
const cardsDir = resolve(here, '../public/cards')

const has = (c: Card) =>
  ['webp', 'png', 'jpg', 'jpeg'].some((e) =>
    existsSync(resolve(cardsDir, `${c.id}.${e}`)),
  )

const L: string[] = []
const p = (s = '') => L.push(s)
const code = (s: string) => {
  p('```text')
  p(s)
  p('```')
  p()
}

p('# ASTRA — Sổ tay render 78 lá')
p()
p('Ảnh chỉ là **phần minh hoạ trung tâm**. Khung foil, tên lá, số La Mã do app tự')
p('vẽ — nên ảnh **không được có chữ, viền hay khung lá bài**.')
p()
p('> ⚠️ **Bài học từ lần render đầu:** prompt cũ dùng cụm "cosmic tarot card')
p('> illustration" khiến model vẽ nguyên một lá bài có khung vàng, chồng lên khung')
p('> của app. Prompt mới đã bỏ hẳn chữ "card" và mô tả **khẳng định** ("tràn viền,')
p('> chạm cả bốn mép") thay vì phủ định ("NO border frame") — vì model ảnh xử lý')
p('> phủ định rất kém, nhắc tới "border" là nó càng vẽ border.')
p()
p('## Quy trình (Gemini)')
p()
p('1. **Sinh 1 ảnh Style reference** bằng prompt ở mục dưới. Render vài lần, chọn')
p('   ảnh ưng nhất. Đây là thứ quyết định 78 lá có cùng tông hay không.')
p('2. Lưu ảnh đó thành `docs/style-ref.png`.')
p('3. Với mỗi lá: **đính kèm `style-ref.png`** vào Gemini + dán prompt')
p('   *"Gemini + ảnh tham chiếu"* của lá đó.')
p('4. Tải ảnh về, đặt tên **chứa `id`** của lá, bỏ vào thư mục `incoming/`.')
p('5. Chạy `npm run import-cards` → tự cắt 2:3, chuyển `.webp`, đẩy vào')
p('   `public/cards/`.')
p()
p('> Làm **1 lá trước** (gợi ý: The High Priestess), import rồi mở app xem thử.')
p('> Ưng rồi mới làm loạt — tránh render 22 lá xong mới phát hiện lệch khung.')
p()
p('> Sau đó ưu tiên **22 Ẩn Chính**. 56 lá Ẩn Phụ trừu tượng hơn, để placeholder')
p('> procedural vẫn ổn.')
p()
p('## Khung ảnh')
p()
p('- Tỉ lệ **2:3 dọc** (ô ảnh trong app là 744×1192 px).')
p('- Ảnh vuông vẫn dùng được — script cắt "cover" về giữa.')
p('- Nền tối/vũ trụ để hoà liền; rìa ảnh sẽ được feather mờ dần nên **đừng để chi')
p('  tiết quan trọng sát mép**.')
p()
p('---')
p()
p('## BƯỚC 1 — Ảnh Style reference (làm một lần, dùng cho cả bộ)')
p()
code(STYLE_REF_PROMPT)
p('Chọn xong lưu thành `docs/style-ref.png`.')
p()
p('> **Vì sao chủ thể là trăng/nước chứ không phải nhân vật?** Ảnh style-ref chỉ')
p('> dùng để khoá *bảng màu, chất nét vàng, độ tiết chế, độ tối của rìa* — chủ thể')
p('> của nó không đi vào 78 lá. Nhưng nếu style-ref có nhân vật, Gemini hay lôi')
p('> hình bóng người đó sang lá khác (nhiễm chủ thể) dù bạn tả chủ thể khác hẳn.')
p('> Chủ thể phi nhân dạng loại bỏ rủi ro đó.')
p()
p('**Kiểm tra trước khi chốt — 4 điểm:**')
p()
p('1. Tràn viền, **không** khung vàng, **không** hoạ tiết ở 4 góc. App đã tự vẽ')
p('   khung foil có cuộn góc rồi; ảnh có viền nữa là chồng hai lớp.')
p('2. **Mép ảnh tối và trống**, tối dần về gần đen. Đây là điều kiện để app làm mờ')
p('   rìa cho ảnh tan vào nền — mép sáng/dày chi tiết sẽ lộ đường cắt.')
p('3. **Tiết chế**, có khoảng nghỉ mắt. Ảnh dày đặc chi tiết sẽ đánh nhau với hoạ')
p('   tiết trên khung app, và 78 lá sẽ bị bệt như nhau.')
p('4. Một chủ thể rõ ràng ở giữa, không có chữ.')
p()
p('---')
p()
p('## Các khối dùng chung')
p()
p('### Ràng buộc bố cục (đã nhúng sẵn trong mọi prompt bên dưới)')
p()
code(RULES)
p('### Mô tả phong cách (chỉ dùng khi KHÔNG đính kèm ảnh tham chiếu)')
p()
code(STYLE_BLOCK)
p('### Negative prompt')
p()
p('**Gemini không có ô này — bỏ qua.** Chỉ dán vào Stable Diffusion / ComfyUI.')
p('Midjourney thì dùng `--no border, frame, card, text`.')
p()
code(NEGATIVE)
p('---')
p()

const done = CARDS.filter(has).length
p(`## Tiến độ: ${done}/${CARDS.length} lá đã có ảnh`)
p()

const groups: [string, Card[]][] = [
  ['Ẩn Chính (22 lá) — ưu tiên làm trước', CARDS.filter((c) => c.arcana === 'major')],
  ['Wands · Lửa (14 lá)', CARDS.filter((c) => c.suit === 'wands')],
  ['Cups · Nước (14 lá)', CARDS.filter((c) => c.suit === 'cups')],
  ['Swords · Khí (14 lá)', CARDS.filter((c) => c.suit === 'swords')],
  ['Pentacles · Đất (14 lá)', CARDS.filter((c) => c.suit === 'pentacles')],
]

for (const [title, list] of groups) {
  p('---')
  p()
  p(`# ${title}`)
  p()
  for (const c of list) {
    p(`## ${has(c) ? '[x]' : '[ ]'} ${c.name}`)
    p()
    p(`**File:** \`public/cards/${c.id}.webp\``)
    p()
    p('**① Gemini + ảnh tham chiếu** — đính kèm `docs/style-ref.png` rồi dán:')
    p()
    code(geminiRefPrompt(c))
    p('<details><summary>② Gemini không có ảnh tham chiếu</summary>')
    p()
    code(geminiPrompt(c))
    p('</details>')
    p()
    p('<details><summary>③ Stable Diffusion / Midjourney (một dòng)</summary>')
    p()
    code(cardPrompt(c))
    p('</details>')
    p()
  }
}

mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, L.join('\n'), 'utf8')
console.log(`Đã ghi sổ tay ${CARDS.length} lá → ${out}  (${done} lá đã có ảnh)`)
