// Lượt bài đang xem dở, để rời trang bốc bài (hoặc F5) rồi quay lại vẫn còn.
//
// sessionStorage chứ không phải localStorage: mỗi tab là một lượt riêng, và mở
// app lần sau thì bắt đầu từ bộ bài như thường. Khoá theo user để người đăng
// nhập kế tiếp trên cùng tab không thấy câu hỏi của người trước.

import type { RawDrawnCard } from './api'

export type CurrentReading = {
  readingId: string
  question: string
  cards: RawDrawnCard[]
}

const keyFor = (userId: string) => `astra:current-reading:${userId}`

export function loadCurrentReading(userId: string): CurrentReading | null {
  try {
    const raw = sessionStorage.getItem(keyFor(userId))
    return raw ? (JSON.parse(raw) as CurrentReading) : null
  } catch {
    return null
  }
}

export function saveCurrentReading(userId: string, reading: CurrentReading): void {
  try {
    sessionStorage.setItem(keyFor(userId), JSON.stringify(reading))
  } catch {
    // Bộ nhớ bị chặn hoặc đầy: mất tiện ích quay lại, không đáng làm hỏng lượt.
  }
}

export function clearCurrentReading(userId: string): void {
  try {
    sessionStorage.removeItem(keyFor(userId))
  } catch {
    // như trên
  }
}
