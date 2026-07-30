// Thu "entropy nghi lễ" — nguyên liệu ngẫu nhiên đến từ chính cử chỉ người hỏi.
//
// Đường di chuột trong lúc xáo bài, thời điểm, cộng thêm nonce crypto → gửi về
// backend để dẫn ra hạt giống → mô phỏng xáo bài thật.
//
// CỐ Ý KHÔNG dùng React state: điểm chuột đến mỗi ~24ms, nếu đẩy vào state thì
// mỗi mẫu sẽ kéo theo một lần re-render giữa lúc `useFrame` đang chạy 60fps.
// Đây là module singleton, ghi vào đệm vòng, không đụng tới React.

const SAMPLE_INTERVAL_MS = 24
const MAX_POINTS = 512

// [x, y, thời điểm tính từ lúc bắt đầu thu]
type Point = [number, number, number]

let isCapturing = false
let diem: Point[] = []
let startTime = 0
let lastSampleTime = 0

function onPointerMove(e: PointerEvent): void {
  const bay_gio = performance.now()
  if (bay_gio - lastSampleTime < SAMPLE_INTERVAL_MS) return
  lastSampleTime = bay_gio
  ghi(e.clientX, e.clientY, bay_gio)
}

function onPointerDown(e: PointerEvent): void {
  // Mỗi lần chạm đều đáng ghi, không bị chặn bởi khoảng lấy mẫu.
  ghi(e.clientX, e.clientY, performance.now())
}

function ghi(x: number, y: number, t: number): void {
  if (diem.length >= MAX_POINTS) diem.shift()
  diem.push([Math.round(x), Math.round(y), Math.round(t - startTime)])
}

/** Bắt đầu thu. Gọi khi mở ô đặt câu hỏi; chạy suốt pha xáo bài. */
export function startCapture(): void {
  if (isCapturing) return
  isCapturing = true
  startTime = performance.now()
  lastSampleTime = 0
  window.addEventListener('pointermove', onPointerMove, { passive: true })
  window.addEventListener('pointerdown', onPointerDown, { passive: true })
}

export function stopCapture(): void {
  if (!isCapturing) return
  isCapturing = false
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerdown', onPointerDown)
}

function randomNonce(): string {
  const uuid =
    typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : String(Date.now())
  const extra = new Uint8Array(8)
  crypto.getRandomValues(extra)
  const hex = Array.from(extra, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${uuid}-${hex}`
}

export type Entropy = {
  points: Point[]
  client_nonce: string
  client_ts: number
  source: 'gesture' | 'system'
}

/**
 * Lấy entropy đã thu được rồi XOÁ đệm (mỗi lượt bốc dùng nguyên liệu riêng).
 *
 * Nếu người dùng ngồi im hoặc dùng thiết bị cảm ứng thì không có đường di
 * chuột — lúc đó dựa hẳn vào nonce crypto. Hàm này KHÔNG BAO GIỜ thất bại.
 */
export function getEntropy(): Entropy {
  const captured = diem
  diem = []
  return {
    points: captured,
    client_nonce: randomNonce(),
    client_ts: Date.now(),
    source: captured.length >= 8 ? 'gesture' : 'system',
  }
}

/** Số điểm đang có — dùng để hiện gợi ý "hãy khẽ di tay trong lúc xáo". */
export function pointCount(): number {
  return diem.length
}
