// Đọc luồng Server-Sent Events bằng fetch + ReadableStream.
//
// KHÔNG dùng `EventSource` của trình duyệt, vì nó chỉ gửi được GET và không
// đặt được header `Authorization`. Phương án nhét token vào query string cũng
// bị loại — token sẽ rò vào access log của mọi proxy trên đường đi.
//
// Tự viết parser thì được cả ba: POST được, gắn Bearer được, và huỷ giữa chừng
// bằng AbortController được.

import { API_BASE, layToken } from './http'

export type SuKienSSE = { event: string; data: unknown }

/** Tách một khung SSE thô thành {event, data}. Trả null nếu chỉ là comment/ping. */
function docKhung(khung: string): SuKienSSE | null {
  let event = 'message'
  const dongData: string[] = []

  for (const dong of khung.split('\n')) {
    // Dòng bắt đầu bằng ':' là comment — server dùng làm ping giữ kết nối.
    if (dong.startsWith(':')) continue
    const viTri = dong.indexOf(':')
    const truong = viTri === -1 ? dong : dong.slice(0, viTri)
    // Bỏ đúng MỘT dấu cách sau dấu hai chấm, theo đúng spec SSE.
    let giaTri = viTri === -1 ? '' : dong.slice(viTri + 1)
    if (giaTri.startsWith(' ')) giaTri = giaTri.slice(1)

    if (truong === 'event') event = giaTri
    else if (truong === 'data') dongData.push(giaTri)
  }

  if (dongData.length === 0) return null
  const tho = dongData.join('\n')
  try {
    return { event, data: JSON.parse(tho) }
  } catch {
    return { event, data: tho }
  }
}

export type TuyChonStream = {
  method?: 'GET' | 'POST'
  body?: unknown
  signal?: AbortSignal
}

/** Mở một luồng SSE và sinh ra từng sự kiện. */
export async function* streamSSE(
  duongDan: string,
  tuyChon: TuyChonStream = {},
): AsyncGenerator<SuKienSSE> {
  const { method = 'GET', body, signal } = tuyChon
  const headers = new Headers({ Accept: 'text/event-stream' })
  const token = layToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (body !== undefined) headers.set('Content-Type', 'application/json')

  const res = await fetch(`${API_BASE}${duongDan}`, {
    method,
    headers,
    credentials: 'include',
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  })

  if (!res.ok || !res.body) {
    let thongDiep = `Không mở được luồng (${res.status}).`
    try {
      const data = await res.json()
      if (typeof data?.detail === 'string') thongDiep = data.detail
    } catch {
      // giữ thông điệp mặc định
    }
    yield { event: 'error', data: { code: 'http', message: thongDiep } }
    return
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let dem = ''

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      // stream:true để ký tự UTF-8 nhiều byte bị cắt giữa hai chunk vẫn ghép
      // lại đúng — tiếng Việt có dấu rất dễ dính lỗi này.
      dem += decoder.decode(value, { stream: true })

      // Các khung ngăn cách nhau bằng một dòng trống.
      let viTri: number
      while ((viTri = dem.indexOf('\n\n')) !== -1) {
        const khung = dem.slice(0, viTri)
        dem = dem.slice(viTri + 2)
        const sk = docKhung(khung)
        if (sk) yield sk
      }
    }
    // Khung cuối có thể không kết thúc bằng dòng trống.
    const conLai = docKhung(dem)
    if (conLai) yield conLai
  } finally {
    reader.cancel().catch(() => {})
  }
}
