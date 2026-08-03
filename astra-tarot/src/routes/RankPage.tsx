// Bảng xếp hạng theo tháng: người xem bài nhiều nhất và lá hay ra nhất.
//
// Mọi người dùng đã đăng nhập đều xem được. Chỉ hiện tên và con số — câu hỏi và
// nội dung bài đọc của mỗi người vẫn là riêng tư.

import { useEffect, useState } from 'react'
import { Avatar } from '../components/Avatar'
import { BarChart } from '../components/BarChart'
import {
  getRankCards,
  getRankMonths,
  getRankUsers,
  type RankCard,
  type RankMonth,
  type RankUser,
} from '../lib/api'
import { useAuth } from '../lib/auth'
import { formatMonthLabel } from '../lib/format'

export function RankPage() {
  const { user, avatarDataUrl } = useAuth()
  const [months, setMonths] = useState<RankMonth[]>([])
  const [month, setMonth] = useState('')
  const [users, setUsers] = useState<RankUser[]>([])
  const [cards, setCards] = useState<RankCard[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const r = await getRankMonths()
        if (!alive) return
        setMonths(r.months)
        setMonth(r.months[0]?.month ?? new Date().toISOString().slice(0, 7))
      } catch (e) {
        if (alive) {
          setError(e instanceof Error ? e.message : 'Không tải được danh sách tháng.')
          setLoading(false)
        }
      }
    })()
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (!month) return
    let alive = true
    setLoading(true)
    void (async () => {
      try {
        const [u, c] = await Promise.all([getRankUsers(month), getRankCards(month)])
        // Đổi tháng nhanh tay thì kết quả của tháng cũ có thể về sau — bỏ qua nó.
        if (!alive) return
        setUsers(u.items)
        setCards(c.items)
        setError(null)
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Không tải được bảng xếp hạng.')
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [month])

  return (
    <div className='trang'>
      <div className='trang-trong trang-rong'>
        <h1 className='trang-tieu-de'>Bảng xếp hạng</h1>

        <div className='form-luoi'>
          <label className='o'>
            <span>Tháng</span>
            <select value={month} onChange={(e) => setMonth(e.target.value)}>
              {months.length === 0 && <option value={month}>{formatMonthLabel(month)}</option>}
              {months.map((m) => (
                <option key={m.month} value={m.month}>
                  {formatMonthLabel(m.month)} · {m.readings} lượt
                </option>
              ))}
            </select>
          </label>
        </div>

        {error && <div className='auth-loi'>{error}</div>}

        {loading ? (
          <div className='summary-waiting'>
            <span className='orbit' /> Đang xếp hạng…
          </div>
        ) : (
          <>
            <h2 className='trang-tieu-de-phu'>Người xem bài nhiều nhất</h2>
            {users.length === 0 ? (
              <p className='trang-mo-ta'>Tháng này chưa có lượt nào.</p>
            ) : (
              <div className='qt-bang-cuon'>
                <table className='qt-bang bxh-bang'>
                  <thead>
                    <tr>
                      <th>Hạng</th>
                      <th>Người xem</th>
                      <th>Lượt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.user_id} className={u.is_me ? 'bxh-toi' : ''}>
                        <td className='bxh-hang'>{u.rank}</td>
                        <td className='qt-ten'>
                          <Avatar
                            userId={u.user_id}
                            name={u.display_name}
                            hasAvatar={u.has_avatar}
                            version={u.avatar_version}
                            dataUrl={u.user_id === user?.id ? avatarDataUrl : null}
                            size={26}
                          />
                          <span>
                            {u.display_name}
                            {u.is_me && <em> · bạn</em>}
                          </span>
                        </td>
                        <td>{u.readings}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <h2 className='trang-tieu-de-phu'>Lá hay ra nhất</h2>
            {cards.length === 0 ? (
              <p className='trang-mo-ta'>Tháng này chưa lá nào được lật.</p>
            ) : (
              <>
                <div className='tk-o bd-o'>
                  <BarChart
                    ariaLabel='Số lần xuất hiện của từng lá trong tháng'
                    items={cards.slice(0, 10).map((c) => ({
                      key: c.card_id,
                      label: c.name,
                      value: c.count,
                      hint: `${c.name}: ${c.count} lần (${c.upright} xuôi · ${c.reversed} ngược)`,
                    }))}
                  />
                </div>
                <div className='qt-bang-cuon'>
                  <table className='qt-bang bxh-bang'>
                    <thead>
                      <tr>
                        <th>Hạng</th>
                        <th>Lá</th>
                        <th>Số lần</th>
                        <th>Xuôi / Ngược</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cards.map((c) => (
                        <tr key={c.card_id}>
                          <td className='bxh-hang'>{c.rank}</td>
                          <td>{c.name}</td>
                          <td>{c.count}</td>
                          <td>
                            {c.upright} / {c.reversed}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}

        <p className='ghi-chu qt-rieng-tu'>
          Bảng này chỉ hiện tên và số lượt. Câu hỏi cùng nội dung bài đọc của mỗi
          người vẫn là riêng tư.
        </p>
      </div>
    </div>
  )
}
