// Vuốt ngang chọn lá + chấm chỉ báo — chỉ dùng trên mobile.
//
// Bắt cử chỉ ở tầng DOM chứ không phải trong cảnh 3D: raycast của R3F chỉ báo
// "chạm trúng lá nào", còn ở đây cần biết CẢ hướng và quãng vuốt, kể cả khi
// ngón tay đi qua chỗ trống giữa hai lá.
//
// Cử chỉ phải gắn vào khoảng hở đầu mạch cuộn (.doc-bai-dinh), KHÔNG phải một
// lớp phủ riêng: lớp phủ nằm ngoài .doc-bai nên hoặc bị .doc-bai che mất, hoặc
// nuốt luôn thao tác cuộn dọc. Gắn vào ruột vùng cuộn thì vuốt dọc để trình
// duyệt tự cuộn, vuốt ngang thì hook này xử lý.

import { useRef, type PointerEvent as REvent } from 'react'

// Quãng vuốt tối thiểu để tính là đổi lá (px).
const SWIPE_THRESHOLD_PX = 44
// Vượt ngưỡng này theo chiều dọc thì coi là đang cuộn, không phải vuốt ngang.
const VERTICAL_THRESHOLD_PX = 34

export type SwipeGesture = {
  onPointerDown: (e: REvent<HTMLDivElement>) => void
  onPointerMove: (e: REvent<HTMLDivElement>) => void
  onPointerUp: () => void
  onPointerCancel: () => void
}

/** Bộ handler để rải lên khoảng hở đầu mạch đọc. */
export function useHorizontalSwipe({
  cardCount,
  focusIndex,
  onChange,
  enabled,
}: {
  cardCount: number
  focusIndex: number
  onChange: (i: number) => void
  /** Tắt hẳn khi không ở chế độ ngắm từng lá (desktop, chưa trải bài…). */
  enabled: boolean
}): SwipeGesture {
  const startPoint = useRef<{ x: number; y: number } | null>(null)
  const hasChanged = useRef(false)

  const move = (direction: -1 | 1) => {
    const next = focusIndex + direction
    if (next < 0 || next >= cardCount) return
    onChange(next)
  }

  return {
    onPointerDown: (e) => {
      if (!enabled) return
      startPoint.current = { x: e.clientX, y: e.clientY }
      hasChanged.current = false
    },
    onPointerMove: (e) => {
      if (!enabled || !startPoint.current || hasChanged.current) return
      const dx = e.clientX - startPoint.current.x
      const dy = e.clientY - startPoint.current.y

      // Nghiêng về phương dọc → buông ra cho trình duyệt cuộn mạch đọc.
      if (Math.abs(dy) > VERTICAL_THRESHOLD_PX && Math.abs(dy) > Math.abs(dx)) {
        startPoint.current = null
        return
      }
      if (Math.abs(dx) >= SWIPE_THRESHOLD_PX) {
        hasChanged.current = true // mỗi lần vuốt chỉ nhảy MỘT lá
        move(dx < 0 ? 1 : -1)
      }
    },
    onPointerUp: () => {
      startPoint.current = null
    },
    onPointerCancel: () => {
      startPoint.current = null
    },
  }
}

/** Tên lá đang xem + ba chấm bấm được, nổi ngay dưới vùng ngắm. */
export function CardIndicator({
  cardCount,
  focusIndex,
  names,
  onChange,
}: {
  cardCount: number
  focusIndex: number
  /** Tên ba lá, để hiện nhãn dưới chấm chỉ báo. */
  names: string[]
  onChange: (i: number) => void
}) {
  return (
    <div className='chi-bao-la'>
      <div className='chi-bao-ten'>{names[focusIndex] ?? ''}</div>
      <div className='chi-bao-cham'>
        {Array.from({ length: cardCount }, (_, i) => (
          <button
            key={i}
            className={`cham${i === focusIndex ? ' cham-dang' : ''}`}
            aria-label={`Xem lá ${i + 1}: ${names[i] ?? ''}`}
            aria-current={i === focusIndex}
            onClick={() => onChange(i)}
          />
        ))}
      </div>
      <div className='chi-bao-goi-y'>vuốt ngang để xem từng lá</div>
    </div>
  )
}
