// Thu "entropy nghi lễ" — nguyên liệu ngẫu nhiên đến từ chính cử chỉ người hỏi.
//
// Đường di chuột trong lúc xáo bài, thời điểm, cộng thêm nonce crypto → gửi về
// backend để dẫn ra hạt giống → mô phỏng xáo bài thật.
//
// CỐ Ý KHÔNG dùng React state: điểm chuột đến mỗi ~24ms, nếu đẩy vào state thì
// mỗi mẫu sẽ kéo theo một lần re-render giữa lúc `useFrame` đang chạy 60fps.
// Đây là module singleton, ghi vào đệm vòng, không đụng tới React.

const KHOANG_LAY_MAU_MS = 24
const SO_DIEM_TOI_DA = 512

// [x, y, thời điểm tính từ lúc bắt đầu thu]
type Diem = [number, number, number]

let dang_thu = false
let diem: Diem[] = []
let moc_bat_dau = 0
let lan_lay_cuoi = 0

function onPointerMove(e: PointerEvent): void {
  const bay_gio = performance.now()
  if (bay_gio - lan_lay_cuoi < KHOANG_LAY_MAU_MS) return
  lan_lay_cuoi = bay_gio
  ghi(e.clientX, e.clientY, bay_gio)
}

function onPointerDown(e: PointerEvent): void {
  // Mỗi lần chạm đều đáng ghi, không bị chặn bởi khoảng lấy mẫu.
  ghi(e.clientX, e.clientY, performance.now())
}

function ghi(x: number, y: number, t: number): void {
  if (diem.length >= SO_DIEM_TOI_DA) diem.shift()
  diem.push([Math.round(x), Math.round(y), Math.round(t - moc_bat_dau)])
}

/** Bắt đầu thu. Gọi khi mở ô đặt câu hỏi; chạy suốt pha xáo bài. */
export function batDauThu(): void {
  if (dang_thu) return
  dang_thu = true
  moc_bat_dau = performance.now()
  lan_lay_cuoi = 0
  window.addEventListener('pointermove', onPointerMove, { passive: true })
  window.addEventListener('pointerdown', onPointerDown, { passive: true })
}

export function dungThu(): void {
  if (!dang_thu) return
  dang_thu = false
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerdown', onPointerDown)
}

function nonceNgauNhien(): string {
  const uuid =
    typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : String(Date.now())
  const them = new Uint8Array(8)
  crypto.getRandomValues(them)
  const hex = Array.from(them, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${uuid}-${hex}`
}

export type Entropy = {
  points: Diem[]
  client_nonce: string
  client_ts: number
  source: 'cu-chi' | 'he-thong'
}

/**
 * Lấy entropy đã thu được rồi XOÁ đệm (mỗi lượt bốc dùng nguyên liệu riêng).
 *
 * Nếu người dùng ngồi im hoặc dùng thiết bị cảm ứng thì không có đường di
 * chuột — lúc đó dựa hẳn vào nonce crypto. Hàm này KHÔNG BAO GIỜ thất bại.
 */
export function layEntropy(): Entropy {
  const thu_duoc = diem
  diem = []
  return {
    points: thu_duoc,
    client_nonce: nonceNgauNhien(),
    client_ts: Date.now(),
    source: thu_duoc.length >= 8 ? 'cu-chi' : 'he-thong',
  }
}

/** Số điểm đang có — dùng để hiện gợi ý "hãy khẽ di tay trong lúc xáo". */
export function soDiemDaThu(): number {
  return diem.length
}
