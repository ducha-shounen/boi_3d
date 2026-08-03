// Xử lý ảnh đại diện phía trình duyệt: cắt vuông, thu nhỏ, nén xuống dưới trần
// mà backend chấp nhận.

const API_BASE = import.meta.env.VITE_API_BASE ?? '/api'

export const AVATAR_SIZE = 128
/** Phải khớp MAX_AVATAR_BYTES bên BE/app/services/avatar_service.py. */
export const AVATAR_MAX_BYTES = 48 * 1024
const AVATAR_MAX_SOURCE_BYTES = 8 * 1024 * 1024
const QUALITY_STEPS = [0.82, 0.7, 0.6, 0.5]

/** base64 nở ra 4/3 so với dữ liệu gốc, cộng phần tiền tố data URI. */
const MAX_DATA_URL_LENGTH = Math.floor((AVATAR_MAX_BYTES * 4) / 3) + 64

function encode(canvas: HTMLCanvasElement, mime: string): string | null {
  for (const q of QUALITY_STEPS) {
    const url = canvas.toDataURL(mime, q)
    // Safari cũ không xuất được webp và lặng lẽ trả về PNG — nếu không kiểm thì
    // ta tưởng đã nén trong khi thực ra ảnh còn nguyên kích thước.
    if (!url.startsWith(`data:${mime}`)) return null
    if (url.length <= MAX_DATA_URL_LENGTH) return url
  }
  return null
}

export async function fileToAvatarDataUrl(file: File): Promise<string> {
  // Chặn TRƯỚC khi giải mã: ảnh 40 megapixel từ điện thoại đủ để treo cả tab.
  if (file.size > AVATAR_MAX_SOURCE_BYTES) {
    throw new Error('Ảnh lớn quá (tối đa 8MB). Chọn ảnh khác nhé.')
  }

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error('Không đọc được ảnh này.')
  }

  const canvas = document.createElement('canvas')
  canvas.width = AVATAR_SIZE
  canvas.height = AVATAR_SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    bitmap.close()
    throw new Error('Trình duyệt không dựng được ảnh.')
  }

  // Cắt vuông ở giữa rồi phủ kín ô — không bóp méo tỉ lệ.
  const side = Math.min(bitmap.width, bitmap.height)
  ctx.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    AVATAR_SIZE,
    AVATAR_SIZE,
  )
  bitmap.close()

  const url = encode(canvas, 'image/webp') ?? encode(canvas, 'image/jpeg')
  if (!url) throw new Error('Ảnh vẫn quá nặng sau khi nén. Thử ảnh khác nhé.')
  return url
}

/** Ảnh của người khác. `version` đổi mỗi lần họ đổi ảnh nên cache HTTP tự hết hiệu lực. */
export function avatarUrl(userId: string, version: number): string {
  return `${API_BASE}/users/${userId}/avatar?v=${version}`
}

/** Chữ cái đầu + màu nền ổn định, dùng khi chưa có ảnh. */
export function avatarSeed(name: string): { initial: string; hue: number } {
  const text = name.trim()
  let hash = 2166136261
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return {
    initial: (text[0] ?? '?').toUpperCase(),
    hue: Math.abs(hash) % 360,
  }
}
