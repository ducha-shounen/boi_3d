 // Lớp gọi HTTP: gắn Bearer, tự làm mới phiên khi 401, dịch lỗi sang tiếng Việt.
//
// Access token được giữ TRONG RAM (module này), không đưa vào localStorage —
// nếu có lỗ hổng XSS thì kẻ tấn công cũng không đọc được. Refresh token nằm
// trong cookie HttpOnly nên JavaScript hoàn toàn không chạm tới.

const API_BASE = import.meta.env.VITE_API_BASE ?? '/api'

let accessToken: string | null = null
// Gọi khi phiên hết hạn hẳn — AuthProvider dùng để đá về màn đăng nhập.
let onSessionExpired: (() => void) | null = null
// Giữ một promise refresh duy nhất: nhiều request cùng 401 thì chỉ làm mới MỘT
// lần, thay vì đua nhau xoay refresh token và tự thu hồi phiên của chính mình.
let refreshPromise: Promise<boolean> | null = null

export function setToken(token: string | null): void {
  accessToken = token
}

export function getToken(): string | null {
  return accessToken
}

export function setSessionExpiredCallback(fn: (() => void) | null): void {
  onSessionExpired = fn
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function readError(res: Response): Promise<string> {
  try {
    const data = await res.json()
    if (typeof data?.detail === 'string') return data.detail
    // Lỗi 422 của FastAPI: detail là mảng các lỗi trường.
    if (Array.isArray(data?.detail) && data.detail[0]?.msg) {
      return String(data.detail[0].msg)
    }
  } catch {
    // không parse được thì rơi xuống thông điệp mặc định
  }
  if (res.status >= 500) return 'Máy chủ đang trục trặc, thử lại một chút nhé.'
  return `Yêu cầu thất bại (${res.status}).`
}

// Kết quả của lần làm mới gần nhất, để nơi gọi lấy được cả thông tin user.
let lastSession: unknown = null

/**
 * Làm mới phiên. SINGLE-FLIGHT: nhiều lời gọi chồng nhau chỉ tạo ĐÚNG MỘT
 * request.
 *
 * Bắt buộc phải như vậy, vì refresh token XOAY VÒNG: nếu hai request cùng gửi
 * một token cũ thì server sẽ coi lần thứ hai là dấu hiệu bị đánh cắp và thu
 * hồi toàn bộ phiên — người dùng bị đá ra ngay giữa chừng. <StrictMode> của
 * React gọi effect hai lần ở chế độ dev nên chuyện này CHẮC CHẮN xảy ra nếu
 * không khoá lại.
 */
export function refreshSession(): Promise<boolean> {
  if (refreshPromise) return refreshPromise
  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      })
      if (!res.ok) {
        lastSession = null
        return false
      }
      const data = await res.json()
      accessToken = data.access_token
      lastSession = data
      return true
    } catch {
      lastSession = null
      return false
    } finally {
      // Nhả khoá ở vòng lặp sự kiện kế tiếp, để các lời gọi nối đuôi trong
      // cùng một tick vẫn dùng chung kết quả này.
      queueMicrotask(() => {
        refreshPromise = null
      })
    }
  })()
  return refreshPromise
}

export function getLastSession<T>(): T | null {
  return lastSession as T | null
}

type RequestOptions = RequestInit & { skipRefresh?: boolean }

/** fetch có gắn token; gặp 401 thì làm mới phiên rồi thử lại ĐÚNG MỘT lần. */
export async function apiFetch(path: string, options: RequestOptions = {}): Promise<Response> {
  const { skipRefresh, ...init } = options
  const headers = new Headers(init.headers)
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  })

  if (res.status !== 401 || skipRefresh) return res

  const ok = await refreshSession()
  if (!ok) {
    accessToken = null
    onSessionExpired?.()
    return res
  }

  const headers2 = new Headers(init.headers)
  headers2.set('Authorization', `Bearer ${accessToken}`)
  if (init.body && !headers2.has('Content-Type')) {
    headers2.set('Content-Type', 'application/json')
  }
  return fetch(`${API_BASE}${path}`, {
    ...init,
    headers: headers2,
    credentials: 'include',
  })
}

export async function apiJson<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const res = await apiFetch(path, options)
  if (!res.ok) throw new ApiError(res.status, await readError(res))
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

export { API_BASE }
