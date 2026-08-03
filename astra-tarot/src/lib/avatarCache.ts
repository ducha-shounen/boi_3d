// Ảnh đại diện của CHÍNH MÌNH, giữ trong localStorage.
//
// Không tải lại ảnh ở mỗi lần mở trang: server chỉ gửi kèm `avatar_version` lúc
// đăng nhập/làm mới phiên, lệch số thì mới đi lấy ảnh mới.
//
// Mọi thao tác đều bọc try/catch: Safari ở chế độ riêng tư ném lỗi ngay tại
// setItem, và một mục hỏng trong kho không được phép làm sập app.

const KEY = 'astra.avatar'

type Cached = {
  userId: string
  version: number
  dataUrl: string
}

export function readCachedAvatar(userId: string, version: number): string | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const c = JSON.parse(raw) as Cached
    if (c.userId !== userId || c.version !== version) return null
    return typeof c.dataUrl === 'string' ? c.dataUrl : null
  } catch {
    return null
  }
}

export function writeCachedAvatar(userId: string, version: number, dataUrl: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ userId, version, dataUrl } satisfies Cached))
  } catch {
    // Hết dung lượng hoặc bị chặn — lần sau chỉ đơn giản là gọi lại API.
  }
}

export function clearCachedAvatar(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // không có gì để dọn
  }
}
