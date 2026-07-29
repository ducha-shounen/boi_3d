// Lớp gọi Backend đọc bài — BẢN THẬT (trước đây là mock).
//
// Luồng một lượt: người dùng gửi câu hỏi kèm entropy → BE bốc 3 lá và trả về
// ngay (không gọi LLM, rất nhanh) → FE mở luồng SSE "khai mở" trong lúc hiệu
// ứng xáo bài còn đang chạy → lá đáp xuống → tự mở luồng "luận giải" → người
// dùng hỏi tiếp. Tất cả nằm trong CÙNG một conversation cho tới lượt bốc mới.

import type { Card } from '../data/cards'
import { CARD_BY_ID } from '../data/cards'
import { apiJson } from './http'
import { streamSSE, type SuKienSSE } from './sse'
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

export type LaBocRaw = {
  position: Position
  card_id: string
  orientation: Orientation
}

export type KetQuaBoc = {
  reading_id: string
  created_at: string
  question: string
  intent: string | null
  cards: LaBocRaw[]
  seed_hex: string
  algo_version: string
  shuffle_log: Record<string, unknown>
  deck_hash: string | null
  status: string
}

export async function bocBai(
  question: string,
  entropy: Entropy,
  signal?: AbortSignal,
): Promise<KetQuaBoc> {
  return apiJson<KetQuaBoc>('/tarot/draw', {
    method: 'POST',
    body: JSON.stringify({ question, entropy }),
    // BẮT BUỘC có đường huỷ. Không có `signal` thì một backend bắt tay TCP
    // xong rồi treo sẽ khiến promise này không bao giờ ngã ngũ — người dùng
    // ngồi nhìn bộ bài xáo mãi mà không có lấy một thông báo.
    signal,
  })
}

/** Đổi kết quả từ BE sang kiểu `Draw` mà tầng 3D đang dùng. */
export function sangDraws(cards: LaBocRaw[]): Draw[] {
  return cards.map((c) => {
    const card = CARD_BY_ID.get(c.card_id)
    if (!card) {
      // Lệch phiên bản bộ bài giữa FE và BE — không làm sập app.
      console.warn(`[astra] Không tìm thấy lá "${c.card_id}" trong bộ bài client.`)
    }
    return {
      card: card ?? taoLaTam(c.card_id),
      orientation: c.orientation,
    }
  })
}

function taoLaTam(id: string): Card {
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

export function nghiaNgan(d: Draw): string {
  return d.orientation === 'upright' ? d.card.upright : d.card.reversed
}

/** Bản xem trước phía client — hiện ngay 3 lá trước khi AI kịp nói gì. */
export function xemTruoc(question: string, draws: Draw[]): Reading {
  return {
    question,
    summary: '',
    cards: draws.map((d, i) => ({
      position: POSITIONS[i],
      card: d.card,
      orientation: d.orientation,
      meaning: nghiaNgan(d),
    })),
  }
}

// ---------------------------------------------------------------------------
// Ba luồng SSE
// ---------------------------------------------------------------------------

export type XuLyLuong = {
  onMeta?: (m: { phase: string; model: string | null; replay: boolean }) => void
  onThinking?: (delta: string) => void
  onChunk: (delta: string) => void
  onCaveat?: (text: string) => void
  onDone?: (d: { message_id: string | null; usage: Record<string, number> }) => void
  onError?: (message: string) => void
}

async function chay(
  gen: AsyncGenerator<SuKienSSE>,
  xl: XuLyLuong,
): Promise<void> {
  for await (const sk of gen) {
    const d = sk.data as Record<string, never>
    switch (sk.event) {
      case 'meta':
        xl.onMeta?.(d as never)
        break
      case 'thinking':
        xl.onThinking?.(String((d as { delta?: string }).delta ?? ''))
        break
      case 'chunk':
        xl.onChunk(String((d as { delta?: string }).delta ?? ''))
        break
      case 'caveat':
        xl.onCaveat?.(String((d as { text?: string }).text ?? ''))
        break
      case 'done':
        xl.onDone?.(d as never)
        break
      case 'error':
        xl.onError?.(
          String((d as { message?: string }).message ?? 'Vũ trụ đang bận, thử lại nhé.'),
        )
        break
    }
  }
}

export function streamKhaiMo(
  readingId: string,
  xl: XuLyLuong,
  signal?: AbortSignal,
): Promise<void> {
  return chay(
    streamSSE(`/tarot/readings/${readingId}/stream/khai-mo`, { signal }),
    xl,
  )
}

export function streamLuanGiai(
  readingId: string,
  xl: XuLyLuong,
  signal?: AbortSignal,
): Promise<void> {
  return chay(
    streamSSE(`/tarot/readings/${readingId}/stream/luan-giai`, { signal }),
    xl,
  )
}

export function streamHoiTiep(
  readingId: string,
  noiDung: string,
  xl: XuLyLuong,
  signal?: AbortSignal,
): Promise<void> {
  return chay(
    streamSSE(`/tarot/readings/${readingId}/messages`, {
      method: 'POST',
      body: { content: noiDung },
      signal,
    }),
    xl,
  )
}

// ---------------------------------------------------------------------------
// Kiểm chứng lượt bốc
// ---------------------------------------------------------------------------

export type KetQuaKiemChung = {
  reading_id: string
  seed_hex: string
  algo_version: string
  stored: LaBocRaw[]
  recomputed: LaBocRaw[]
  match: boolean
  seed_match: boolean
}

export function kiemChung(readingId: string): Promise<KetQuaKiemChung> {
  return apiJson<KetQuaKiemChung>(`/tarot/readings/${readingId}/verify`)
}

// ---------------------------------------------------------------------------
// Hồ sơ & ký ức
// ---------------------------------------------------------------------------

export type HoSo = {
  display_name: string | null
  birth_date: string | null
  birth_time: string | null
  birth_place: string | null
  gender: string | null
  pronoun_pair: string | null
  relationship_status: string | null
  occupation: string | null
  focus_areas: string[]
  avoid_topics: string[]
  tone_pref: 'am-ap' | 'thang-than' | 'huyen-bi'
  depth_pref: 'ngan' | 'vua' | 'sau'
  belief_stance: 'tham-khao' | 'tin' | 'hoai-nghi'
  notes: string | null
}

export type TuyChonHoSo = {
  pronoun_pairs: { key: string; nhan: string }[]
  focus_areas: string[]
}

export type KyUc = {
  readings_count: number
  rolling_summary: string | null
  recurring_themes: Record<string, number>
  open_threads: string[]
  la_hay_ra: {
    card_id: string
    name: string
    n: number
    upright: number
    reversed: number
  }[]
}

export const layTuyChonHoSo = () => apiJson<TuyChonHoSo>('/me/profile/options')
export const layHoSo = () => apiJson<HoSo>('/me/profile')
export const luuHoSo = (h: HoSo) =>
  apiJson<HoSo>('/me/profile', { method: 'PUT', body: JSON.stringify(h) })
export const layKyUc = () => apiJson<KyUc>('/me/memory')
export const xoaKyUc = () => apiJson<void>('/me/memory', { method: 'DELETE' })

// ---------------------------------------------------------------------------
// Lịch sử
// ---------------------------------------------------------------------------

export type LaTomTat = {
  position: string
  card_id: string
  name: string
  orientation: Orientation
}

export type LuotTomTat = {
  id: string
  created_at: string
  question: string
  intent: string | null
  status: string
  cards: LaTomTat[]
}

export type LoiThoai = {
  id: string
  seq: number
  role: string
  phase: string
  content: string
  created_at: string
}

export type ChiTietLuot = LuotTomTat & {
  seed_hex: string
  algo_version: string
  shuffle_log: Record<string, unknown>
  prompt_version: string
  model: string | null
  token_usage: Record<string, number>
  flags: Record<string, unknown>
  messages: LoiThoai[]
}

export const layLichSu = (cursor?: string, intent?: string) => {
  const q = new URLSearchParams({ limit: '20' })
  if (cursor) q.set('cursor', cursor)
  if (intent) q.set('intent', intent)
  return apiJson<{ items: LuotTomTat[]; next_cursor: string | null }>(
    `/tarot/readings?${q}`,
  )
}
export const layChiTietLuot = (id: string) =>
  apiJson<ChiTietLuot>(`/tarot/readings/${id}`)
export const xoaLuot = (id: string) =>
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
  gioi_han_hieu_luc: number
  da_dung_hom_nay: number
}

export type ThongKe = {
  tong_luot: number
  tong_user: number
  token: {
    cache_hit: number
    cache_miss: number
    output: number
    ti_le_cache_hit: number
  }
  chi_phi_usd_uoc_tinh: number
  chi_phi_moi_luot_usd: number
  theo_chu_de: Record<string, number>
  top_la: { name: string; n: number }[]
}

export const layDanhSachUser = () => apiJson<UserAdmin[]>('/admin/users')
export const taoUser = (b: {
  username: string
  display_name?: string
  role?: string
}) =>
  apiJson<{ user: UserAdmin; password: string }>('/admin/users', {
    method: 'POST',
    body: JSON.stringify(b),
  })
export const suaUser = (id: string, b: Record<string, unknown>) =>
  apiJson<UserAdmin>(`/admin/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(b),
  })
export const resetMatKhau = (id: string) =>
  apiJson<{ user: UserAdmin; password: string }>(
    `/admin/users/${id}/reset-password`,
    { method: 'POST' },
  )
export const layThongKe = () => apiJson<ThongKe>('/admin/stats')

// ---------------------------------------------------------------------------
// Hạn mức bốc bài mỗi ngày
// ---------------------------------------------------------------------------

export type HanMuc = {
  da_dung: number
  gioi_han: number
  con_lai: number
  het_han_muc: boolean
  reset_luc: string
  giay_toi_khi_reset: number
}

export const layHanMuc = () => apiJson<HanMuc>('/me/quota')

/** Đổi số giây còn lại thành lời nhắn tiếng Việt gọn. */
export function moTaThoiGianReset(giay: number): string {
  if (giay < 3600) return `${Math.max(1, Math.round(giay / 60))} phút nữa`
  if (giay < 6 * 3600) return `${Math.round(giay / 3600)} giờ nữa`
  return 'nửa đêm nay'
}
