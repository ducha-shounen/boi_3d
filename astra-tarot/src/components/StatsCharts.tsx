// Khu biểu đồ của trang quản trị.
//
// Token và chi phí tách thành hai biểu đồ thay vì một cái hai trục Y: trục thứ
// hai đòi thêm thang, thêm nhãn, thêm chú giải phân biệt trục — gấp đôi code cho
// một thứ khó đọc hơn.

import { BarChart } from './BarChart'
import { LineChart } from './LineChart'
import type { DailyPoint } from '../lib/api'
import { formatDayShort } from '../lib/format'
import { labelIntent } from '../lib/labels'

const MAU_LUOT = '#e8dcb0'
const MAU_NGUOI = '#8fb8f0'
const MAU_HIT = '#7fd8a8'
const MAU_MISS = '#f0a988'
const MAU_OUT = '#c3a6f0'

export type StatsChartsProps = {
  daily: DailyPoint[]
  byIntent: Record<string, number>
}

export function StatsCharts({ daily, byIntent }: StatsChartsProps) {
  const labels = daily.map((p) => formatDayShort(p.day))

  const intentItems = Object.entries(byIntent)
    .sort((a, b) => b[1] - a[1])
    .map(([key, value]) => ({ key, label: labelIntent(key), value }))

  return (
    <div className='bd-luoi'>
      <section className='tk-o bd-o'>
        <h3 className='bd-tieu-de'>Lượt bói mỗi ngày</h3>
        <LineChart
          labels={labels}
          ariaLabel='Số lượt bói theo ngày'
          series={[
            {
              key: 'readings',
              label: 'Lượt bói',
              color: MAU_LUOT,
              values: daily.map((p) => p.readings),
              area: true,
            },
          ]}
        />
      </section>

      <section className='tk-o bd-o'>
        <h3 className='bd-tieu-de'>Người dùng hoạt động mỗi ngày</h3>
        <LineChart
          labels={labels}
          ariaLabel='Số người dùng hoạt động theo ngày'
          series={[
            {
              key: 'users',
              label: 'Người dùng',
              color: MAU_NGUOI,
              values: daily.map((p) => p.active_users),
              area: true,
            },
          ]}
        />
      </section>

      <section className='tk-o bd-o'>
        <h3 className='bd-tieu-de'>Token mỗi ngày</h3>
        <LineChart
          labels={labels}
          ariaLabel='Số token theo ngày'
          series={[
            {
              key: 'hit',
              label: 'Cache hit',
              color: MAU_HIT,
              values: daily.map((p) => p.cache_hit),
            },
            {
              key: 'miss',
              label: 'Cache miss',
              color: MAU_MISS,
              values: daily.map((p) => p.cache_miss),
            },
            {
              key: 'out',
              label: 'Sinh ra',
              color: MAU_OUT,
              values: daily.map((p) => p.output),
            },
          ]}
        />
      </section>

      <section className='tk-o bd-o'>
        <h3 className='bd-tieu-de'>Chi phí ước tính mỗi ngày</h3>
        <LineChart
          labels={labels}
          ariaLabel='Chi phí USD theo ngày'
          yFormat={(v) => `$${v.toFixed(4)}`}
          series={[
            {
              key: 'cost',
              label: 'USD',
              color: MAU_LUOT,
              values: daily.map((p) => p.cost_usd),
              area: true,
            },
          ]}
        />
      </section>

      <section className='tk-o bd-o'>
        <h3 className='bd-tieu-de'>Tỉ lệ cache-hit</h3>
        <LineChart
          labels={labels}
          ariaLabel='Tỉ lệ cache hit theo ngày'
          max={100}
          yFormat={(v) => `${Math.round(v)}%`}
          series={[
            {
              key: 'rate',
              label: 'Cache hit',
              color: MAU_HIT,
              // Ngày không có lượt nào thì tỉ lệ không tồn tại — để null cho
              // đường bị ngắt, đừng vẽ thành 0% như thể cache đã hỏng.
              values: daily.map((p) => (p.readings > 0 ? p.cache_hit_rate : null)),
            },
          ]}
        />
      </section>

      <section className='tk-o bd-o'>
        <h3 className='bd-tieu-de'>Chủ đề người dùng hỏi</h3>
        {intentItems.length === 0 ? (
          <p className='ghi-chu'>Chưa có dữ liệu.</p>
        ) : (
          <BarChart items={intentItems} ariaLabel='Số lượt theo chủ đề' />
        )}
      </section>
    </div>
  )
}
