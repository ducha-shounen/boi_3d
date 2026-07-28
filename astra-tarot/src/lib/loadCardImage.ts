// Nạp ảnh AI trung tâm từ public/cards/<id>.<ext>.
// Thử lần lượt các đuôi; không có/ lỗi thì resolve(null) để dùng placeholder.

const EXTS = ['webp', 'png', 'jpg', 'jpeg']
const cache = new Map<string, Promise<HTMLImageElement | null>>()

function tryLoad(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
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
      if (img) return img
    }
    return null
  })()

  cache.set(id, p)
  return p
}
