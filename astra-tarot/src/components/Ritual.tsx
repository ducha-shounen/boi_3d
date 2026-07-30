import { ShuffleDeck } from './ShuffleDeck'
import { DrawnCard } from './DrawnCard'
import type { Draw } from '../lib/api'

// Các pha của toàn bộ nghi thức xem bài.
//  home      – bộ bài rung rinh lơ lửng, chờ chạm để mở popup hỏi
//  shuffling – đang xáo (che thời gian chờ API)
//  dealing   – trao 3 lá ra 3 vị trí
//  waiting   – 3 lá đã lật, đang đợi "vũ trụ đọc bài" (BE trả summary)
//  result    – đã có diễn giải
export type RitualPhase =
  | 'home'
  | 'shuffling'
  | 'dealing'
  | 'waiting'
  | 'result'

/** Bố cục desktop: ba lá dàn ngang, thấy hết cùng lúc. */
export const SLOTS: [number, number, number][] = [
  [-2.2, -0.25, 0.4],
  [0, 0.15, 0.6],
  [2.2, -0.25, 0.4],
]

// Bố cục desktop khi đã có kết quả: ba lá dồn lên nửa trên, nhường nửa dưới
// cho bài luận giải. Con số bám theo khung nhìn (z=8.4, fov 35° → khung cao
// ≈5.30 world unit) sao cho chân lá vừa chạm mép trên của mạch chữ ở 57dvh
// (.doc-bai-dinh trong index.css). Đổi một bên thì phải đổi bên kia.
const LIFT_UP = 1.02
const SCALE_DESKTOP = 0.5
const SCALE_DESKTOP_RESULT = 0.53

// Mobile: màn dọc quá hẹp để bày ba lá mà vẫn nhìn rõ hoa văn, nên lá đang xem
// ra giữa và phóng to, hai lá kia lùi ra sau làm nền.
const CENTER_SLOT: [number, number, number] = [0, -0.05, 1.4]
const SIDE_X = 2.9
const SIDE_Z = -1.1
const SCALE_CENTER = 0.74
const SCALE_SIDE = 0.32

function layoutFor(
  i: number,
  focusIndex: number | null,
  hasResult: boolean,
): { slot: [number, number, number]; scale: number } {
  if (focusIndex === null) {
    const [x, y, z] = SLOTS[i]
    if (!hasResult) return { slot: SLOTS[i], scale: SCALE_DESKTOP }
    // Đã có bài luận giải → nhường nửa dưới cho chữ, ba lá dồn lên và to ra.
    return { slot: [x, y + LIFT_UP, z], scale: SCALE_DESKTOP_RESULT }
  }

  if (i === focusIndex) return { slot: CENTER_SLOT, scale: SCALE_CENTER }

  // Lá đứng trước tiêu điểm nép trái, đứng sau nép phải. Cách nhau một chút
  // theo chiều sâu để hai lá cùng bên không chồng khít lên nhau.
  const offset = i - focusIndex
  const x = offset < 0 ? -SIDE_X : SIDE_X
  const z = SIDE_Z - (Math.abs(offset) - 1) * 0.5
  return { slot: [x, -0.1, z], scale: SCALE_SIDE }
}

export function Ritual({
  phase,
  runId,
  draws,
  focusIndex = null,
  onPick,
  onShuffleComplete,
  onLanded,
  onMove,
  onSelectCard,
}: {
  phase: RitualPhase
  runId: number
  draws: Draw[] | null
  /** null = bày cả ba lá (desktop). Số = chỉ số lá đang xem (mobile). */
  focusIndex?: number | null
  onPick: () => void
  onShuffleComplete: () => void
  onLanded: (i: number) => void
  onMove: (label: string | null) => void
  /** Chạm vào một lá ở rìa để đưa nó ra giữa. */
  onSelectCard?: (i: number) => void
}) {
  const retreated = phase === 'dealing' || phase === 'waiting' || phase === 'result'

  return (
    <group>
      <ShuffleDeck
        runId={runId}
        playing={phase === 'shuffling'}
        retreat={retreated}
        idle={phase === 'home'}
        onPick={onPick}
        onComplete={onShuffleComplete}
        onMove={onMove}
        demoIndex={null}
      />
      {draws &&
        retreated &&
        draws.map((d, i) => {
          const { slot, scale } = layoutFor(i, focusIndex, phase === 'result')
          return (
            <DrawnCard
              key={`${runId}-${i}`}
              card={d.card}
              slot={slot}
              scale={scale}
              delay={0.15 + i * 0.35}
              revealed // tự lật ngửa: người dùng thấy ngay lá mình bốc
              reversed={d.orientation === 'reversed'}
              onClick={() => onSelectCard?.(i)}
              onLanded={() => onLanded(i)}
            />
          )
        })}
    </group>
  )
}
