// Đọc SSE bằng fetch + ReadableStream thay vì `EventSource`: EventSource chỉ
// gửi được GET và không đặt được header Authorization, còn nhét token vào query
// string thì rò vào access log của mọi proxy trên đường đi.

import { API_BASE, getToken } from './http'

export type SSEEvent = { event: string; data: unknown }

/** Tách một frame SSE thô thành {event, data}. Trả null nếu chỉ là comment/ping. */
function parseFrame(frame: string): SSEEvent | null {
  let event = 'message'
  const dataLines: string[] = []

  for (const line of frame.split('\n')) {
    // Dòng bắt đầu bằng ':' là comment — server dùng làm ping giữ kết nối.
    if (line.startsWith(':')) continue
    const frameEnd = line.indexOf(':')
    const truong = frameEnd === -1 ? line : line.slice(0, frameEnd)
    // Bỏ đúng MỘT dấu cách sau dấu hai chấm, theo đúng spec SSE.
    let giaTri = frameEnd === -1 ? '' : line.slice(frameEnd + 1)
    if (giaTri.startsWith(' ')) giaTri = giaTri.slice(1)

    if (truong === 'event') event = giaTri
    else if (truong === 'data') dataLines.push(giaTri)
  }

  if (dataLines.length === 0) return null
  const raw = dataLines.join('\n')
  try {
    return { event, data: JSON.parse(raw) }
  } catch {
    return { event, data: raw }
  }
}

export type StreamOptions = {
  method?: 'GET' | 'POST'
  body?: unknown
  signal?: AbortSignal
}

/** Mở một luồng SSE và sinh ra từng sự kiện. */
export async function* streamSSE(
  path: string,
  options: StreamOptions = {},
): AsyncGenerator<SSEEvent> {
  const { method = 'GET', body, signal } = options
  const headers = new Headers({ Accept: 'text/event-stream' })
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (body !== undefined) headers.set('Content-Type', 'application/json')

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    credentials: 'include',
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  })

  if (!res.ok || !res.body) {
    let message = `Không mở được luồng (${res.status}).`
    try {
      const data = await res.json()
      if (typeof data?.detail === 'string') message = data.detail
    } catch {
      // giữ thông điệp mặc định
    }
    yield { event: 'error', data: { code: 'http', message: message } }
    return
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      // stream:true để ký tự UTF-8 nhiều byte bị cắt giữa hai chunk vẫn ghép
      // lại đúng — tiếng Việt có dấu rất dễ dính lỗi này.
      buffer += decoder.decode(value, { stream: true })

      // Các frame ngăn cách nhau bằng một dòng trống.
      let frameEnd: number
      while ((frameEnd = buffer.indexOf('\n\n')) !== -1) {
        const frame = buffer.slice(0, frameEnd)
        buffer = buffer.slice(frameEnd + 2)
        const event = parseFrame(frame)
        if (event) yield event
      }
    }
    // Khung cuối có thể không kết thúc bằng dòng trống.
    const remaining = parseFrame(buffer)
    if (remaining) yield remaining
  } finally {
    reader.cancel().catch(() => {})
  }
}
