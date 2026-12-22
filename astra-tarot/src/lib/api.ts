// Lớp gọi Backend đọc bài — BẢN THẬT (trước đây là mock).
//
// Luồng một lượt: người dùng gửi câu hỏi kèm entropy → BE bốc 3 lá và trả về
// ngay (không gọi LLM, rất nhanh) → FE mở luồng SSE "khai mở" trong lúc hiệu
// ứng xáo bài còn đang chạy → lá đáp xuống → tự mở luồng "luận giải" → người
// dùng hỏi tiếp. Tất cả nằm trong CÙNG một conversation cho tới lượt bốc mới.

import type { Card } from '../data/cards'
import { CARD_BY_ID } from '../data/cards'
import type { User as AuthUser } from './auth'
import { apiJson } from './http'
import { streamSSE, type SSEEvent } from './sse'
import type { Entropy } from './entropy'

export type Orientation = 'upright' | 'reversed'

// 3 vị trí trải bài Quá khứ – Hiện tại – Tương lai.
export const POSITIONS = ['Quá khứ', 'Hiện tại', 'Tương lai'] as const
export type Position = (typeof POSITIONS)[number]

export type Draw = { card: Card; orientation: Orientation }

export type CardReading = {
  position: Position
  card: Card
  orientation: Orientation
  meaning: string // nghĩa ngắn của lá theo chiều (client tự biết, hiện ngay)
}

export type Reading = {
  question: string
  cards: CardReading[]
  summary: string // diễn giải tổng do BE trả về
}

// Độ dài hiệu ứng xáo bài (ms). Đây là con số CHỦ: ShuffleDeck co giãn vũ đạo
// của mình cho vừa đúng nó, nên tới mốc này bộ bài chắc chắn đã về chồng gọn và
// đứng yên. Đổi số này thì vũ đạo tự co giãn theo, không phải sửa gì thêm.
export const SHUFFLE_MS = 8_500

// Mốc lấy entropy: đủ lâu để người dùng kịp di tay, đủ sớm để BE trả lá trước
// khi hiệu ứng xáo kết thúc.
export const ENTROPY_WINDOW_MS = 2_600

// ---------------------------------------------------------------------------
// Bốc bài
// ---------------------------------------------------------------------------

export type RawDrawnCard = {
  position: Position
  card_id: string
  orientation: Orientation
}

export type DrawResult = {
  reading_id: string
  created_at: string
  question: string
  intent: string | null
  cards: RawDrawnCard[]
  seed_hex: string
  algo_version: string
  shuffle_log: Record<string, unknown>
  deck_hash: string | null
  status: string
}

export async function drawCards(
  question: string,
  entropy: Entropy,
  signal?: AbortSignal,
): Promise<DrawResult> {
  return apiJson<DrawResult>('/tarot/draw', {
    method: 'POST',
    body: JSON.stringify({ question, entropy }),
    // BẮT BUỘC có đường huỷ. Không có `signal` thì một backend bắt tay TCP
    // xong rồi treo sẽ khiến promise này không bao giờ ngã ngũ — người dùng
    // ngồi nhìn bộ bài xáo mãi mà không có lấy một thông báo.
    signal,
  })
}

/** Đổi kết quả từ BE sang kiểu `Draw` mà tầng 3D đang dùng. */
export function toDraws(cards: RawDrawnCard[]): Draw[] {
  return cards.map((c) => {
    const card = CARD_BY_ID.get(c.card_id)
    if (!card) {
      // Lệch phiên bản bộ bài giữa FE và BE — không làm sập app.
      console.warn(`[astra] Không tìm thấy lá "${c.card_id}" trong bộ bài client.`)
    }
    return {
      card: card ?? makePlaceholderCard(c.card_id),
      orientation: c.orientation,
    }
  })
}

function makePlaceholderCard(id: string): Card {
  return {
    id,
    name: 'Lá lạ',
    arcana: 'major',
    number: 0,
    numeral: '?',
    motif: 'star',
    subtitle: 'KHÔNG RÕ',
    upright: 'Không đọc được lá này.',
    reversed: 'Không đọc được lá này.',
    keywords: [],
    aiSubject: '',
  }
}

export function shortMeaning(d: Draw): string {
  return d.orientation === 'upright' ? d.card.upright : d.card.reversed
}

/** Bản xem trước phía client — hiện ngay 3 lá trước khi AI kịp nói gì. */
export function previewReading(question: string, draws: Draw[]): Reading {
  return {
    question,
    summary: '',
    cards: draws.map((d, i) => ({
      position: POSITIONS[i],
      card: d.card,
      orientation: d.orientation,
      meaning: shortMeaning(d),
    })),
  }
}

// ---------------------------------------------------------------------------
// Ba luồng SSE
// ---------------------------------------------------------------------------

export type StreamHandlers = {
  onMeta?: (m: { phase: string; model: string | null; replay: boolean }) => void
  onThinking?: (delta: string) => void
  onChunk: (delta: string) => void
  onCaveat?: (text: string) => void
  onDone?: (d: { message_id: string | null; usage: Record<string, number> }) => void
  onError?: (message: string) => void
}

async function chay(
  generator: AsyncGenerator<SSEEvent>,
  handlers: StreamHandlers,
): Promise<void> {
  try {
    await dispatch(generator, handlers)
  } catch (err) {
    // Tự huỷ khi rời trang thì im lặng; rớt mạng thì phải báo, nếu không con
    // trỏ cứ nhấp nháy mãi.
    if ((err as { name?: string } | null)?.name === 'AbortError') return
    handlers.onError?.('Mất kết nối giữa chừng. Tải lại trang để xem tiếp nhé.')
  }
}

async function dispatch(
  generator: AsyncGenerator<SSEEvent>,
  handlers: StreamHandlers,
): Promise<void> {
  for await (const event of generator) {
    const d = event.data as Record<string, never>
    switch (event.event) {
      case 'meta':
        handlers.onMeta?.(d as never)
        break
      case 'thinking':
        handlers.onThinking?.(String((d as { delta?: string }).delta ?? ''))
        break
      case 'chunk':
        handlers.onChunk(String((d as { delta?: string }).delta ?? ''))
        break
      case 'caveat':
        handlers.onCaveat?.(String((d as { text?: string }).text ?? ''))
        break
      case 'done':
        handlers.onDone?.(d as never)
        break
      case 'error':
        handlers.onError?.(
          String((d as { message?: string }).message ?? 'Vũ trụ đang bận, thử lại nhé.'),
        )
        break
    }
  }
}

export function streamOpening(
  readingId: string,
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  return chay(
    streamSSE(`/tarot/readings/${readingId}/stream/opening`, { signal }),
    handlers,
  )
}

export function streamInterpretation(
  readingId: string,
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  return chay(
    streamSSE(`/tarot/readings/${readingId}/stream/interpretation`, { signal }),
    handlers,
  )
}

export function streamFollowUp(
  readingId: string,
  noiDung: string,
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  return chay(
    streamSSE(`/tarot/readings/${readingId}/messages`, {
      method: 'POST',
      body: { content: noiDung },
      signal,
    }),
    handlers,
  )
}

// ---------------------------------------------------------------------------
// Kiểm chứng lượt bốc
// ---------------------------------------------------------------------------

export type VerifyResult = {
  reading_id: string
  seed_hex: string
  algo_version: string
  stored: RawDrawnCard[]
  recomputed: RawDrawnCard[]
  match: boolean
  seed_match: boolean
}

export function verifyDraw(readingId: string): Promise<VerifyResult> {
  return apiJson<VerifyResult>(`/tarot/readings/${readingId}/verify`)
}

// ---------------------------------------------------------------------------
// Hồ sơ & ký ức
// ---------------------------------------------------------------------------

export type Profile = {
  // Tên hiển thị KHÔNG ở đây — nó thuộc tài khoản (updateAccount), xem lib/auth.tsx.
  birth_date: string | null
  birth_time: string | null
  birth_place: string | null
  gender: string | null
  pronoun_pair: string | null
  relationship_status: string | null
  occupation: string | null
  focus_areas: string[]
  avoid_topics: string[]
  tone_pref: 'warm' | 'direct' | 'mystical'
  depth_pref: 'short' | 'medium' | 'deep'
  belief_stance: 'reflective' | 'believer' | 'skeptic'
  notes: string | null
}

export type ProfileOptions = {
  pronoun_pairs: { key: string; label: string }[]
  focus_areas: string[]
}

export type Memory = {
  readings_count: number
  rolling_summary: string | null
  recurring_themes: Record<string, number>
  open_threads: string[]
  top_cards: {
    card_id: string
    name: string
    count: number
    upright: number
    reversed: number
  }[]
}

export const getProfileOptions = () => apiJson<ProfileOptions>('/me/profile/options')
export const getProfile = () => apiJson<Profile>('/me/profile')
export const saveProfile = (h: Profile) =>
  apiJson<Profile>('/me/profile', { method: 'PUT', body: JSON.stringify(h) })
export const getMemory = () => apiJson<Memory>('/me/memory')
export const clearMemory = () => apiJson<void>('/me/memory', { method: 'DELETE' })

// ---------------------------------------------------------------------------
// Lịch sử
// ---------------------------------------------------------------------------

export type CardSummary = {
  position: string
  card_id: string
  name: string
  orientation: Orientation
}

export type ReadingSummary = {
  id: string
  created_at: string
  question: string
  intent: string | null
  status: string
  cards: CardSummary[]
}

export type ChatMessage = {
  id: string
  seq: number
  role: string
  phase: string
  content: string
  created_at: string
}

export type ReadingDetail = ReadingSummary & {
  seed_hex: string
  algo_version: string
  shuffle_log: Record<string, unknown>
  prompt_version: string
  model: string | null
  token_usage: Record<string, number>
  flags: Record<string, unknown>
  messages: ChatMessage[]
}

export const getHistory = (cursor?: string, intent?: string) => {
  const q = new URLSearchParams({ limit: '20' })
  if (cursor) q.set('cursor', cursor)
  if (intent) q.set('intent', intent)
  return apiJson<{ items: ReadingSummary[]; next_cursor: string | null }>(
    `/tarot/readings?${q}`,
  )
}
export const getReadingDetail = (id: string) =>
  apiJson<ReadingDetail>(`/tarot/readings/${id}`)
export const deleteReading = (id: string) =>
  apiJson<void>(`/tarot/readings/${id}`, { method: 'DELETE' })

// ---------------------------------------------------------------------------
// Quản trị
// ---------------------------------------------------------------------------

export type UserAdmin = {
  id: string
  username: string
  display_name: string | null
  role: 'admin' | 'user'
  is_active: boolean
  must_change_password: boolean
  created_at: string
  last_login_at: string | null
  locked_until: string | null
  readings_count: number
  /** null = đang theo mặc định hệ thống */
  daily_limit: number | null
  effective_daily_limit: number
  used_today: number
  avatar_version: number
  has_avatar: boolean
}

export type Stats = {
  total_readings: number
  total_users: number
  token: {
    cache_hit: number
    cache_miss: number
    output: number
    cache_hit_rate: number
  }
  estimated_cost_usd: number
  cost_per_reading_usd: number
  by_intent: Record<string, number>
  top_cards: { card_id: string; name: string; count: number }[]
}

export type DailyPoint = {
  day: string
  readings: number
  active_users: number
  cache_hit: number
  cache_miss: number
  output: number
  cache_hit_rate: number
  cost_usd: number
}

export const listUsers = () => apiJson<UserAdmin[]>('/admin/users')
export const createUser = (b: {
  username: string
  display_name?: string
  role?: string
}) =>
  apiJson<{ user: UserAdmin; password: string }>('/admin/users', {
    method: 'POST',
    body: JSON.stringify(b),
  })
export const updateUser = (id: string, b: Record<string, unknown>) =>
  apiJson<UserAdmin>(`/admin/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(b),
  })
export const resetPassword = (id: string) =>
  apiJson<{ user: UserAdmin; password: string }>(
    `/admin/users/${id}/reset-password`,
    { method: 'POST' },
  )
export const getStats = () => apiJson<Stats>('/admin/stats')
export const getStatsDaily = (days = 30) =>
  apiJson<{ days: number; tz: string; points: DailyPoint[] }>(
    `/admin/stats/daily?days=${days}`,
  )

// ---------------------------------------------------------------------------
// Tài khoản & ảnh đại diện
// ---------------------------------------------------------------------------

// Ba hàm ghi đều trả về User để gọi setUser() một phát là thanh điều hướng và
// cache localStorage cùng cập nhật.

export const updateAccount = (b: { display_name: string | null }) =>
  apiJson<AuthUser>('/me/account', { method: 'PATCH', body: JSON.stringify(b) })
export const getMyAvatar = () =>
  apiJson<{ data_url: string; version: number }>('/me/avatar')
export const putMyAvatar = (dataUrl: string) =>
  apiJson<AuthUser>('/me/avatar', {
    method: 'PUT',
    body: JSON.stringify({ data_url: dataUrl }),
  })
export const deleteMyAvatar = () => apiJson<AuthUser>('/me/avatar', { method: 'DELETE' })

// ---------------------------------------------------------------------------
// Bảng xếp hạng
// ---------------------------------------------------------------------------

export type RankMonth = { month: string; readings: number }

export type RankUser = {
  rank: number
  user_id: string
  display_name: string
  readings: number
  is_me: boolean
  avatar_version: number
  has_avatar: boolean
}

export type RankCard = {
  rank: number
  card_id: string
  name: string
  count: number
  upright: number
  reversed: number
}

export const getRankMonths = () => apiJson<{ months: RankMonth[] }>('/rank/months')
export const getRankUsers = (month: string) =>
  apiJson<{ month: string; total_readings: number; items: RankUser[] }>(
    `/rank/users?month=${month}`,
  )
export const getRankCards = (month: string) =>
  apiJson<{ month: string; total_cards: number; items: RankCard[] }>(
    `/rank/cards?month=${month}`,
  )

// ---------------------------------------------------------------------------
// Hạn mức bốc bài mỗi ngày
// ---------------------------------------------------------------------------

export type Quota = {
  used: number
  limit: number
  remaining: number
  exhausted: boolean
  reset_at: string
  seconds_until_reset: number
}

export const getQuota = () => apiJson<Quota>('/me/quota')

/** Đổi số giây còn lại thành lời nhắn tiếng Việt gọn. */
export function describeResetTime(giay: number): string {
  if (giay < 3600) return `${Math.max(1, Math.round(giay / 60))} phút nữa`
  if (giay < 6 * 3600) return `${Math.round(giay / 3600)} giờ nữa`
  return 'nửa đêm nay'
}
