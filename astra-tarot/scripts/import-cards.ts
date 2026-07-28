// Nhập ảnh đã render thủ công vào bộ bài.
// Đặt ảnh vào thư mục incoming/ (tên file chứa id của lá), rồi chạy:
//   npm run import-cards
// Script sẽ cắt về 2:3, chuyển .webp và ghi vào public/cards/<id>.webp
import { readdirSync, mkdirSync, existsSync } from 'node:fs'
import { dirname, resolve, extname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { CARDS } from '../src/data/cards'

const here = dirname(fileURLToPath(import.meta.url))
const IN = resolve(here, '../incoming')
const OUT = resolve(here, '../public/cards')

// 2:3 dọc, dư kích thước so với ô ảnh 744×1192 trong app
const W = 1024,
  H = 1536

const IMG_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp'])

mkdirSync(IN, { recursive: true })
mkdirSync(OUT, { recursive: true })

const files = readdirSync(IN).filter((f) => IMG_EXT.has(extname(f).toLowerCase()))

if (files.length === 0) {
  console.log(`Không có ảnh nào trong ${IN}`)
  console.log('Đặt ảnh vào đó với tên chứa id của lá, ví dụ: major-02-the-high-priestess.png')
  process.exit(0)
}

// khớp id dài trước để "cups-01" không nuốt mất "cups-01x"
const ids = [...CARDS].sort((a, b) => b.id.length - a.id.length)

let ok = 0
const unmatched: string[] = []

for (const f of files) {
  const stem = basename(f, extname(f)).toLowerCase()
  const card = ids.find((c) => stem === c.id || stem.includes(c.id))
  if (!card) {
    unmatched.push(f)
    continue
  }
  const dest = resolve(OUT, `${card.id}.webp`)
  await sharp(resolve(IN, f))
    .resize(W, H, { fit: 'cover', position: 'centre' })
    .webp({ quality: 88 })
    .toFile(dest)
  console.log(`✓ ${f}  →  public/cards/${card.id}.webp   (${card.name})`)
  ok++
}

if (unmatched.length) {
  console.log(`\n✗ Không khớp id (bỏ qua ${unmatched.length} file):`)
  for (const f of unmatched) console.log(`   ${f}`)
  console.log('   Đổi tên file cho chứa id của lá — xem danh sách trong docs/ai-prompts.md')
}

const have = CARDS.filter((c) =>
  ['webp', 'png', 'jpg', 'jpeg'].some((e) => existsSync(resolve(OUT, `${c.id}.${e}`))),
).length
console.log(`\nĐã nhập ${ok} ảnh. Bộ bài: ${have}/${CARDS.length} lá có ảnh.`)
