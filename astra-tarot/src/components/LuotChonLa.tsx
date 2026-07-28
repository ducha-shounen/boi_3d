// Vuốt ngang chọn lá + chấm chỉ báo — chỉ dùng trên mobile.
//
// Bắt cử chỉ ở tầng DOM chứ không phải trong cảnh 3D: raycast của R3F chỉ báo
// "chạm trúng lá nào", còn ở đây cần biết CẢ hướng và quãng vuốt, kể cả khi
// ngón tay đi qua chỗ trống giữa hai lá.
//
// Bản trước dựng một lớp `.vung-vuot` position:fixed đè lên nửa trên màn hình,
// và nó KHÔNG BAO GIỜ nhận được cử chỉ nào: .doc-bai phủ kín khung nhìn với
// z-index 23, còn lớp đó chỉ có 22 — mọi ngón tay đều rơi vào mạch cuộn.
//
// Nâng z-index lên cũng không cứu được: lúc đó lớp phủ lại nuốt mất thao tác
// CUỘN, vì nó nằm ngoài .doc-bai nên trình duyệt không có gì để cuộn theo
// chiều dọc. Lời giải là gắn thẳng cử chỉ vào khoảng hở đầu mạch cuộn
// (.doc-bai-dinh) — vuốt dọc thì trình duyệt tự cuộn vì đó chính là ruột của
// vùng cuộn, vuốt ngang thì hook này xử lý.

import { useRef, type PointerEvent as REvent } from 'react'

// Quãng vuốt tối thiểu để tính là đổi lá (px).
const NGUONG_VUOT = 44
// Vượt ngưỡng này theo chiều dọc thì coi là đang cuộn, không phải vuốt ngang.
const NGUONG_DOC = 34

export type CuChiVuot = {
  onPointerDown: (e: REvent<HTMLDivElement>) => void
  onPointerMove: (e: REvent<HTMLDivElement>) => void
  onPointerUp: () => void
  onPointerCancel: () => void
}

/** Bộ handler để rải lên khoảng hở đầu mạch đọc. */
export function useVuotNgang({
  soLa,
  tieuDiem,
  onDoi,
  bat,
}: {
  soLa: number
  tieuDiem: number
  onDoi: (i: number) => void
  /** Tắt hẳn khi không ở chế độ ngắm từng lá (desktop, chưa trải bài…). */
  bat: boolean
}): CuChiVuot {
  const batDau = useRef<{ x: number; y: number } | null>(null)
  const daDoi = useRef(false)

  const doi = (huong: -1 | 1) => {
    const moi = tieuDiem + huong
    if (moi < 0 || moi >= soLa) return
    onDoi(moi)
  }

  return {
    onPointerDown: (e) => {
      if (!bat) return
      batDau.current = { x: e.clientX, y: e.clientY }
      daDoi.current = false
    },
    onPointerMove: (e) => {
      if (!bat || !batDau.current || daDoi.current) return
      const dx = e.clientX - batDau.current.x
      const dy = e.clientY - batDau.current.y

      // Nghiêng về phương dọc → buông ra cho trình duyệt cuộn mạch đọc.
      if (Math.abs(dy) > NGUONG_DOC && Math.abs(dy) > Math.abs(dx)) {
        batDau.current = null
        return
      }
      if (Math.abs(dx) >= NGUONG_VUOT) {
        daDoi.current = true // mỗi lần vuốt chỉ nhảy MỘT lá
        doi(dx < 0 ? 1 : -1)
      }
    },
    onPointerUp: () => {
      batDau.current = null
    },
    onPointerCancel: () => {
      batDau.current = null
    },
  }
}

/** Tên lá đang xem + ba chấm bấm được, nổi ngay dưới vùng ngắm. */
export function ChiBaoLa({
  soLa,
  tieuDiem,
  ten,
  onDoi,
}: {
  soLa: number
  tieuDiem: number
  /** Tên ba lá, để hiện nhãn dưới chấm chỉ báo. */
  ten: string[]
  onDoi: (i: number) => void
}) {
  return (
    <div className='chi-bao-la'>
      <div className='chi-bao-ten'>{ten[tieuDiem] ?? ''}</div>
      <div className='chi-bao-cham'>
        {Array.from({ length: soLa }, (_, i) => (
          <button
            key={i}
            className={`cham${i === tieuDiem ? ' cham-dang' : ''}`}
            aria-label={`Xem lá ${i + 1}: ${ten[i] ?? ''}`}
            aria-current={i === tieuDiem}
            onClick={() => onDoi(i)}
          />
        ))}
      </div>
      <div className='chi-bao-goi-y'>vuốt ngang để xem từng lá</div>
    </div>
  )
}
