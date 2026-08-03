// Biểu đồ cột NGANG. Nhãn ở đây là tên chủ đề và tên lá bài — cột dọc sẽ cắt
// mất chữ, cột ngang thì không.

import { niceMax } from '../lib/chartScale'

export type BarItem = {
  key: string
  label: string
  value: number
  hint?: string
}

export type BarChartProps = {
  items: BarItem[]
  max?: number
  valueFormat?: (v: number) => string
  color?: string
  ariaLabel: string
}

// Xem chú thích về VIEW_W trong LineChart.tsx.
const VIEW_W = 480
const LABEL_W = 128
const ROW_H = 24
const BAR_H = 12

export function BarChart({
  items,
  max,
  valueFormat = (v) => String(v),
  color = 'rgba(226,196,110,0.75)',
  ariaLabel,
}: BarChartProps) {
  const height = Math.max(ROW_H, items.length * ROW_H) + 8
  const top = max ?? niceMax(Math.max(0, ...items.map((i) => i.value)))
  const trackW = VIEW_W - LABEL_W - 46

  return (
    <div className='bd-khung'>
      <svg
        className='bd-svg'
        viewBox={`0 0 ${VIEW_W} ${height}`}
        role='img'
        aria-label={ariaLabel}
      >
        {items.map((item, i) => {
          const y = i * ROW_H + 8
          const w = top > 0 ? (trackW * item.value) / top : 0
          return (
            <g key={item.key}>
              <text className='bd-nhan' x={0} y={y + BAR_H - 2}>
                {item.label}
              </text>
              <rect
                x={LABEL_W}
                y={y}
                width={trackW}
                height={BAR_H}
                rx={3}
                fill='rgba(160,170,220,0.10)'
              />
              <rect x={LABEL_W} y={y} width={w} height={BAR_H} rx={3} fill={color}>
                <title>{item.hint ?? `${item.label}: ${valueFormat(item.value)}`}</title>
              </rect>
              <text className='bd-nhan' x={LABEL_W + trackW + 8} y={y + BAR_H - 2}>
                {valueFormat(item.value)}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
