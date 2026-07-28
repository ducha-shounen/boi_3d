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

// --- Bố cục desktop ở pha ĐÃ CÓ KẾT QUẢ ------------------------------------
// Lúc này nửa dưới màn hình thuộc về bài luận giải, nên ba lá phải dồn lên nửa
// trên — nếu để nguyên giữa cảnh thì chân lá bị tấm chữ cắt ngang.
//
// Con số dẫn ra từ khung nhìn: ở z=8.4 với fov 35°, nửa chiều cao thấy được là
// 8.4·tan(17.5°) ≈ 2.65, tức cả khung cao ≈ 5.30 world unit.
//
// Bản trước nâng 1.25 với cỡ 0.58 thì lá GIỮA (slot y=+0.15) có đỉnh ở
// 0.15 + 1.25 + 2.54/2 ≈ 2.67 > 2.65 — tức đã tràn khỏi mép trên và bị cắt mất
// một dải. Hạ xuống và thu nhỏ một chút để cả ba lá lọt trọn trong khung:
//   lá giữa   đỉnh  0.15 + 1.02 + 1.16 ≈ 2.33  → cách mép trên ~6%
//   lá hai bên đáy  -0.25 + 1.02 − 1.16 ≈ −0.39 → ~57% tính từ mép trên
// Nhờ vậy mép trên của mạch chữ (57dvh, xem .doc-bai-dinh trong index.css)
// vừa đúng chạm chân lá. Đổi một bên thì phải đổi bên kia.
const NANG_LEN = 1.02
const CO_DESKTOP = 0.5
const CO_DESKTOP_KET_QUA = 0.53

// --- Bố cục mobile: một lá ở giữa, hai lá kia nép sang bên ------------------
// Màn dọc quá hẹp để bày ba lá cùng lúc mà vẫn nhìn rõ được hoa văn. Nên ở đây
// lá đang xem được đưa ra giữa và phóng to, hai lá còn lại lùi ra sau làm nền.
// Hạ thấp và thu nhỏ cùng nhịp với bản desktop: lá lùi khỏi dòng tiêu đề ASTRA
// ở góc trên và chừa thêm chỗ cho cụm chấm chọn lá phía dưới.
const GIUA: [number, number, number] = [0, -0.05, 1.4]
const BEN_CANH_X = 2.9
const BEN_CANH_Z = -1.1
const CO_GIUA = 0.74
const CO_BEN_CANH = 0.32

function boCuc(
  i: number,
  tieuDiem: number | null,
  daCoKetQua: boolean,
): { slot: [number, number, number]; scale: number } {
  if (tieuDiem === null) {
    const [x, y, z] = SLOTS[i]
    if (!daCoKetQua) return { slot: SLOTS[i], scale: CO_DESKTOP }
    // Đã có bài luận giải → nhường nửa dưới cho chữ, ba lá dồn lên và to ra.
    return { slot: [x, y + NANG_LEN, z], scale: CO_DESKTOP_KET_QUA }
  }

  if (i === tieuDiem) return { slot: GIUA, scale: CO_GIUA }

  // Lá đứng trước tiêu điểm nép trái, đứng sau nép phải. Cách nhau một chút
  // theo chiều sâu để hai lá cùng bên không chồng khít lên nhau.
  const lech = i - tieuDiem
  const x = lech < 0 ? -BEN_CANH_X : BEN_CANH_X
  const z = BEN_CANH_Z - (Math.abs(lech) - 1) * 0.5
  return { slot: [x, -0.1, z], scale: CO_BEN_CANH }
}

export function Ritual({
  phase,
  runId,
  draws,
  tieuDiem = null,
  onPick,
  onShuffleComplete,
  onLanded,
  onMove,
  onChonLa,
}: {
  phase: RitualPhase
  runId: number
  draws: Draw[] | null
  /** null = bày cả ba lá (desktop). Số = chỉ số lá đang xem (mobile). */
  tieuDiem?: number | null
  onPick: () => void
  onShuffleComplete: () => void
  onLanded: (i: number) => void
  onMove: (label: string | null) => void
  /** Chạm vào một lá ở rìa để đưa nó ra giữa. */
  onChonLa?: (i: number) => void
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
          const { slot, scale } = boCuc(i, tieuDiem, phase === 'result')
          return (
            <DrawnCard
              key={`${runId}-${i}`}
              card={d.card}
              slot={slot}
              scale={scale}
              delay={0.15 + i * 0.35}
              revealed // tự lật ngửa: người dùng thấy ngay lá mình bốc
              reversed={d.orientation === 'reversed'}
              onClick={() => onChonLa?.(i)}
              onLanded={() => onLanded(i)}
            />
          )
        })}
    </group>
  )
}
