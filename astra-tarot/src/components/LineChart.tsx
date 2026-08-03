// Biểu đồ đường vẽ bằng SVG thuần — không thêm thư viện chart nào.
//
// viewBox CỐ ĐỊNH + width:100% ở CSS: biểu đồ tự co giãn theo cột mà không cần
// đo container hay ResizeObserver. Nét vẫn dày đúng 1 pixel nhờ
// vector-effect="non-scaling-stroke".

import { areaPath, linePath, niceMax, ticksFor, xAt, type Box } from '../lib/chartScale'

export type ChartSeries = {
  key: string
  label: string
  color: string
  values: (number | null)[]
  area?: boolean
}

export type LineChartProps = {
  labels: string[]
  series: ChartSeries[]
  height?: number
  /** Ép trần trục Y — dùng cho tỉ lệ phần trăm (max=100). */
  max?: number
  yFormat?: (v: number) => string
  ariaLabel: string
}

// Bề rộng viewBox phải xấp xỉ bề rộng thật của ô (~480px với lưới 2 cột), nếu
// không mọi chữ bị co theo tỉ lệ và không còn đọc được.
const VIEW_W = 480
const BOX_BASE = { w: VIEW_W, padL: 44, padR: 10, padT: 12, padB: 24 }

const shortNumber = (v: number) => {
  if (v >= 1_000_000) return `${Math.round(v / 100_000) / 10}M`
  if (v >= 1_000) return `${Math.round(v / 100) / 10}k`
  return String(Math.round(v * 100) / 100)
}

export function LineChart({
  labels,
  series,
  height = 200,
  max,
  yFormat = shortNumber,
  ariaLabel,
}: LineChartProps) {
  const box: Box = { ...BOX_BASE, h: height }
  const n = labels.length

  const peak = Math.max(
    0,
    ...series.flatMap((s) => s.values.filter((v): v is number => v != null)),
  )
  const top = max ?? niceMax(peak)
  const ticks = ticksFor(top)

  // Nhãn trục X thưa ra, nếu không 30 ngày sẽ đè chồng lên nhau.
  const labelStep = Math.max(1, Math.ceil(n / 6))

  return (
    <div className='bd-khung'>
      <svg
        className='bd-svg'
        viewBox={`0 0 ${VIEW_W} ${height}`}
        role='img'
        aria-label={ariaLabel}
      >
        {ticks.map((t) => {
          const y = box.padT + (box.h - box.padT - box.padB) * (1 - (top ? t / top : 0))
          return (
            <g key={t}>
              <line
                className='bd-luoi-ngang'
                x1={box.padL}
                x2={VIEW_W - box.padR}
                y1={y}
                y2={y}
                vectorEffect='non-scaling-stroke'
              />
              <text className='bd-nhan' x={box.padL - 6} y={y + 3.5} textAnchor='end'>
                {yFormat(t)}
              </text>
            </g>
          )
        })}

        {labels.map((lb, i) =>
          i % labelStep === 0 || i === n - 1 ? (
            <text
              key={lb + i}
              className='bd-nhan'
              x={xAt(i, n, box)}
              y={height - 6}
              textAnchor='middle'
            >
              {lb}
            </text>
          ) : null,
        )}

        {series.map((s) => (
          <g key={s.key}>
            {s.area && (
              <path d={areaPath(s.values, box, top)} fill={s.color} fillOpacity={0.14} />
            )}
            <path
              d={linePath(s.values, box, top)}
              fill='none'
              stroke={s.color}
              strokeWidth={1.6}
              strokeLinejoin='round'
              strokeLinecap='round'
              vectorEffect='non-scaling-stroke'
            />
            {/* Chấm mang <title> để trình duyệt tự hiện tooltip — không cần JS. */}
            {s.values.map((v, i) =>
              v == null ? null : (
                <circle
                  key={`${s.key}-${i}`}
                  cx={xAt(i, n, box)}
                  cy={
                    box.padT +
                    (box.h - box.padT - box.padB) * (1 - (top ? Math.min(1, v / top) : 0))
                  }
                  r={n > 40 ? 1.4 : 2.2}
                  fill={s.color}
                >
                  <title>{`${labels[i]} · ${s.label}: ${yFormat(v)}`}</title>
                </circle>
              ),
            )}
          </g>
        ))}
      </svg>

      {series.length > 1 && (
        <div className='bd-chu-giai'>
          {series.map((s) => (
            <span key={s.key}>
              <i className='bd-cham' style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
