// Nạp ảnh AI trung tâm từ public/cards/<id>.<ext>.
// Thử lần lượt các đuôi; không có/ lỗi thì resolve(null) để dùng placeholder.

const EXTS = ['webp', 'png', 'jpg', 'jpeg']
const cache = new Map<string, Promise<HTMLImageElement | null>>()
// Ảnh đã nạp xong, đọc đồng bộ được — TarotCard dùng để dựng mặt lá MỘT lần
// có ảnh luôn, khỏi dựng bản giữ chỗ rồi dựng lại (mỗi lần ~5 canvas 1024×1792).
const ready = new Map<string, HTMLImageElement | null>()

export const peekCardImage = (id: string) => ready.get(id)

function tryLoad(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    // decode() giải mã ngoài luồng chính; không có nó thì drawImage lên canvas
    // lúc trao bài sẽ giải mã đồng bộ và làm đứng hình.
    img.onload = () => img.decode().then(() => resolve(img), () => resolve(img))
    img.onerror = () => resolve(null)
    img.src = url
  })
}

export function loadCardImage(id: string): Promise<HTMLImageElement | null> {
  const hit = cache.get(id)
  if (hit) return hit

  const p = (async () => {
    for (const ext of EXTS) {
      const img = await tryLoad(`${import.meta.env.BASE_URL}cards/${id}.${ext}`)
      if (img) {
        ready.set(id, img)
        return img
      }
    }
    ready.set(id, null)
    return null
  })()

  cache.set(id, p)
  return p
}
