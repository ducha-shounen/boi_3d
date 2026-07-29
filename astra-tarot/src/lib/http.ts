 // Lớp gọi HTTP: gắn Bearer, tự làm mới phiên khi 401, dịch lỗi sang tiếng Việt.
//
// Access token được giữ TRONG RAM (module này), không đưa vào localStorage —
// nếu có lỗ hổng XSS thì kẻ tấn công cũng không đọc được. Refresh token nằm
// trong cookie HttpOnly nên JavaScript hoàn toàn không chạm tới.

const API_BASE = import.meta.env.VITE_API_BASE ?? '/api'

let accessToken: string | null = null
// Gọi khi phiên hết hạn hẳn — AuthProvider dùng để đá về màn đăng nhập.
let onHetPhien: (() => void) | null = null
// Giữ một promise refresh duy nhất: nhiều request cùng 401 thì chỉ làm mới MỘT
// lần, thay vì đua nhau xoay refresh token và tự thu hồi phiên của chính mình.
let dangLamMoi: Promise<boolean> | null = null

export function datToken(token: string | null): void {
  accessToken = token
}

export function layToken(): string | null {
  return accessToken
}

export function datCallbackHetPhien(fn: (() => void) | null): void {
  onHetPhien = fn
}

export class LoiApi extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'LoiApi'
    this.status = status
  }
}

async function doc_loi(res: Response): Promise<string> {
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
let phienGanNhat: unknown = null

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
export function lamMoiPhien(): Promise<boolean> {
  if (dangLamMoi) return dangLamMoi
  dangLamMoi = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      })
      if (!res.ok) {
        phienGanNhat = null
        return false
      }
      const data = await res.json()
      accessToken = data.access_token
      phienGanNhat = data
      return true
    } catch {
      phienGanNhat = null
      return false
    } finally {
      // Nhả khoá ở vòng lặp sự kiện kế tiếp, để các lời gọi nối đuôi trong
      // cùng một tick vẫn dùng chung kết quả này.
      queueMicrotask(() => {
        dangLamMoi = null
      })
    }
  })()
  return dangLamMoi
}

export function layPhienGanNhat<T>(): T | null {
  return phienGanNhat as T | null
}

type TuyChon = RequestInit & { boQuaLamMoi?: boolean }

/** fetch có gắn token; gặp 401 thì làm mới phiên rồi thử lại ĐÚNG MỘT lần. */
export async function apiFetch(duongDan: string, tuyChon: TuyChon = {}): Promise<Response> {
  const { boQuaLamMoi, ...init } = tuyChon
  const headers = new Headers(init.headers)
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const res = await fetch(`${API_BASE}${duongDan}`, {
    ...init,
    headers,
    credentials: 'include',
  })

  if (res.status !== 401 || boQuaLamMoi) return res

  const ok = await lamMoiPhien()
  if (!ok) {
    accessToken = null
    onHetPhien?.()
    return res
  }

  const headers2 = new Headers(init.headers)
  headers2.set('Authorization', `Bearer ${accessToken}`)
  if (init.body && !headers2.has('Content-Type')) {
    headers2.set('Content-Type', 'application/json')
  }
  return fetch(`${API_BASE}${duongDan}`, {
    ...init,
    headers: headers2,
    credentials: 'include',
  })
}

export async function apiJson<T>(duongDan: string, tuyChon: TuyChon = {}): Promise<T> {
  const res = await apiFetch(duongDan, tuyChon)
  if (!res.ok) throw new LoiApi(res.status, await doc_loi(res))
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

export { API_BASE }
