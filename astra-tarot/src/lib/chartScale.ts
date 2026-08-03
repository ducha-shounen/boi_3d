// Toán học cho biểu đồ SVG: chia vạch, quy đổi toạ độ, dựng path.
// Không React, không DOM — để component chart chỉ còn phần JSX.

export type Box = {
  w: number
  h: number
  padL: number
  padR: number
  padT: number
  padB: number
}

/** Làm tròn trần lên số "đẹp" (1/2/5 × 10^n) để vạch chia không ra 3.7, 7.4… */
export function niceMax(raw: number, ticks = 4): number {
  if (!Number.isFinite(raw) || raw <= 0) return ticks
  const rough = raw / ticks
  const mag = 10 ** Math.floor(Math.log10(rough))
  const norm = rough / mag
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10
  return step * mag * ticks
}

export function ticksFor(max: number, count = 4): number[] {
  return Array.from({ length: count + 1 }, (_, i) => (max * i) / count)
}

export function xAt(i: number, n: number, box: Box): number {
  const usable = box.w - box.padL - box.padR
  return n <= 1 ? box.padL + usable / 2 : box.padL + (usable * i) / (n - 1)
}

export function yAt(v: number, max: number, box: Box): number {
  const usable = box.h - box.padT - box.padB
  const ratio = max > 0 ? Math.min(1, Math.max(0, v / max)) : 0
  return box.padT + usable * (1 - ratio)
}

const round = (n: number) => Math.round(n * 100) / 100

/**
 * Đường gấp khúc. `null` là ngày không có dữ liệu: đoạn bị NGẮT chứ không nối
 * thẳng qua, nếu không biểu đồ sẽ bịa ra một xu hướng không có thật.
 */
export function linePath(values: (number | null)[], box: Box, max: number): string {
  const parts: string[] = []
  let penDown = false
  values.forEach((v, i) => {
    if (v == null) {
      penDown = false
      return
    }
    const x = round(xAt(i, values.length, box))
    const y = round(yAt(v, max, box))
    parts.push(`${penDown ? 'L' : 'M'}${x} ${y}`)
    penDown = true
  })
  return parts.join(' ')
}

/** Vùng tô dưới đường — chỉ dựng khi mọi điểm đều có dữ liệu, tránh hình thù lạ. */
export function areaPath(values: (number | null)[], box: Box, max: number): string {
  const points = values
    .map((v, i) => ({ v, i }))
    .filter((p): p is { v: number; i: number } => p.v != null)
  if (points.length < 2) return ''

  const base = round(box.h - box.padB)
  const head = points
    .map((p, k) => {
      const x = round(xAt(p.i, values.length, box))
      const y = round(yAt(p.v, max, box))
      return `${k === 0 ? 'M' : 'L'}${x} ${y}`
    })
    .join(' ')
  const first = round(xAt(points[0].i, values.length, box))
  const last = round(xAt(points[points.length - 1].i, values.length, box))
  return `${head} L${last} ${base} L${first} ${base} Z`
}
