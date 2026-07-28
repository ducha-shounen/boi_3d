// Xuất bộ bài sang BE/app/data/deck.json — nguồn dữ liệu cho prompt và cho
// thuật toán xáo bài ở backend.
//
// Chạy: npm run export-deck        (ghi file)
//       npm run export-deck -- --check   (chỉ so hash, lệch thì exit 1)
//
// Cố ý BỎ `aiSubject` và `motif`: chúng chỉ phục vụ việc render ảnh, nhét vào
// prompt thì tốn khoảng 4k token vô ích.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CARDS, SUIT_INFO, type Card, type Suit } from '../src/data/cards'

const here = dirname(fileURLToPath(import.meta.url))
const outPath = resolve(here, '../../BE/app/data/deck.json')

// Tên nguyên tố bằng tiếng Việt — prompt framework cần để dạy model tổ hợp
// nghĩa (nghĩa Ẩn Phụ trong cards.ts dùng chung cho cả 4 chất).
const VI_ELEMENT: Record<Suit, string> = {
  wands: 'Lửa',
  cups: 'Nước',
  swords: 'Khí',
  pentacles: 'Đất',
}

type DeckCard = {
  id: string
  name: string
  arcana: 'major' | 'minor'
  suit: Suit | null
  number: number
  numeral: string
  subtitle: string
  upright: string
  reversed: string
  keywords: string[]
}

// Thứ tự khoá cố định — hash phải ổn định giữa các lần chạy.
const toDeckCard = (c: Card): DeckCard => ({
  id: c.id,
  name: c.name,
  arcana: c.arcana,
  suit: c.suit ?? null,
  number: c.number,
  numeral: c.numeral,
  subtitle: c.subtitle,
  upright: c.upright,
  reversed: c.reversed,
  keywords: c.keywords,
})

const cards = CARDS.map(toDeckCard)

const suits = Object.fromEntries(
  (Object.keys(SUIT_INFO) as Suit[]).map((s) => [
    s,
    {
      name: SUIT_INFO[s].name,
      element: SUIT_INFO[s].element,
      vi_element: VI_ELEMENT[s],
      theme: SUIT_INFO[s].theme,
    },
  ]),
)

// Hash chỉ tính trên nội dung bài + chất, KHÔNG gồm generated_at — nếu không
// thì mỗi lần chạy lại sẽ ra hash khác dù dữ liệu y hệt.
const hash = createHash('sha256')
  .update(JSON.stringify({ suits, cards }))
  .digest('hex')

const check = process.argv.includes('--check')

if (check) {
  if (!existsSync(outPath)) {
    console.error('✗ Chưa có deck.json. Chạy: npm run export-deck')
    process.exit(1)
  }
  const cu = JSON.parse(readFileSync(outPath, 'utf8')) as { hash?: string }
  if (cu.hash !== hash) {
    console.error(
      `✗ deck.json đã lỗi thời.\n  trên đĩa: ${cu.hash}\n  hiện tại: ${hash}\n  Chạy: npm run export-deck`,
    )
    process.exit(1)
  }
  console.log(`✓ deck.json khớp cards.ts (${hash.slice(0, 12)}…)`)
  process.exit(0)
}

if (cards.length !== 78) {
  console.error(`✗ Bộ bài phải có đúng 78 lá, đang có ${cards.length}.`)
  process.exit(1)
}

mkdirSync(dirname(outPath), { recursive: true })
writeFileSync(
  outPath,
  JSON.stringify(
    {
      deck_version: '1',
      generated_at: new Date().toISOString(),
      hash,
      suits,
      cards,
    },
    null,
    2,
  ) + '\n',
  'utf8',
)

console.log(`✓ Đã ghi ${cards.length} lá → ${outPath}`)
console.log(`  hash: ${hash}`)
