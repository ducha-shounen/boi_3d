// Trang quản trị: tạo/khoá/đặt lại mật khẩu người dùng + thống kê vận hành.
//
// Không có tự đăng ký, nên đây là con đường duy nhất để có tài khoản mới.

import { useEffect, useState, type FormEvent } from 'react'
import { Avatar } from '../components/Avatar'
import { StatsCharts } from '../components/StatsCharts'
import { formatDateTimeShort } from '../lib/format'
import {
  listUsers,
  getStats,
  getStatsDaily,
  resetPassword,
  updateUser,
  createUser,
  type DailyPoint,
  type Stats,
  type UserAdmin,
} from '../lib/api'

export function AdminPage() {
  const [users, setUsers] = useState<UserAdmin[]>([])
  const [stats, setStats] = useState<Stats | null>(null)
  const [daily, setDaily] = useState<DailyPoint[]>([])
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [newPassword, setNewPassword] = useState<{ u: string; p: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    const [u, t, d] = await Promise.all([listUsers(), getStats(), getStatsDaily(30)])
    setUsers(u)
    setStats(t)
    setDaily(d.points)
  }

  useEffect(() => {
    void load()
  }, [])

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      const result = await createUser({
        username: username.trim(),
        display_name: displayName.trim() || undefined,
      })
      setNewPassword({ u: result.user.username, p: result.password })
      setUsername('')
      setDisplayName('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tạo được tài khoản.')
    }
  }

  const toggleLock = async (u: UserAdmin) => {
    await updateUser(u.id, { is_active: !u.is_active })
    await load()
  }

  const resetPwd = async (u: UserAdmin) => {
    if (!confirm(`Đặt lại mật khẩu cho “${u.username}”?`)) return
    const result = await resetPassword(u.id)
    setNewPassword({ u: result.user.username, p: result.password })
    await load()
  }

  // -1 là quy ước "quay về mặc định hệ thống"; 0 nghĩa là khoá bốc bài.
  const updateDailyLimit = async (u: UserAdmin, gt: string) => {
    const parsed = gt.trim() === '' ? -1 : Number(gt)
    if (Number.isNaN(parsed) || parsed < -1 || parsed > 200) return
    await updateUser(u.id, { daily_limit: parsed })
    await load()
  }

  return (
    <div className='trang'>
      <div className='trang-trong trang-rong'>
        <h1 className='trang-tieu-de'>Quản trị</h1>

        {stats && (
          <div className='tk-luoi'>
            <div className='tk-o'>
              <div className='tk-so'>{stats.total_readings}</div>
              <div className='tk-nhan'>lượt xem bài</div>
            </div>
            <div className='tk-o'>
              <div className='tk-so'>{stats.total_users}</div>
              <div className='tk-nhan'>tài khoản</div>
            </div>
            <div className='tk-o'>
              <div className='tk-so'>{stats.token.cache_hit_rate}%</div>
              <div className='tk-nhan'>cache-hit prompt</div>
            </div>
            <div className='tk-o'>
              <div className='tk-so'>${stats.estimated_cost_usd.toFixed(3)}</div>
              <div className='tk-nhan'>
                chi phí (~${stats.cost_per_reading_usd.toFixed(5)}/lượt)
              </div>
            </div>
          </div>
        )}

        {stats && stats.top_cards.length > 0 && (
          <p className='ghi-chu'>
            Lá hay ra nhất:{' '}
            {stats.top_cards.slice(0, 6).map((l) => `${l.name} (${l.count})`).join(' · ')}
          </p>
        )}

        {stats && daily.length > 0 && (
          <>
            <h2 className='trang-tieu-de-phu'>30 ngày gần nhất</h2>
            <StatsCharts daily={daily} byIntent={stats.by_intent} />
          </>
        )}

        <h2 className='trang-tieu-de-phu'>Tạo tài khoản</h2>
        <form className='qt-form' onSubmit={handleCreate}>
          <input
            className='auth-input'
            placeholder='tên đăng nhập'
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
          <input
            className='auth-input'
            placeholder='tên hiển thị (tuỳ chọn)'
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
          <button className='auth-cta nut-vua' type='submit' disabled={!username.trim()}>
            Tạo
          </button>
        </form>
        {error && <div className='auth-loi'>{error}</div>}

        {newPassword && (
          <div className='qt-mat-khau'>
            Mật khẩu tạm cho <strong>{newPassword.u}</strong>:{' '}
            <code>{newPassword.p}</code>
            <div className='ghi-chu'>
              Chỉ hiện một lần — hệ thống không lưu bản gốc. Người dùng sẽ bị ép
              đổi ở lần đăng nhập đầu.
            </div>
            <button className='nut-vua' onClick={() => setNewPassword(null)}>
              Đã ghi lại
            </button>
          </div>
        )}

        <h2 className='trang-tieu-de-phu'>Tài khoản</h2>
        <div className='qt-bang-cuon'>
          <table className='qt-bang'>
            <thead>
              <tr>
                <th>Tên</th>
                <th>Vai trò</th>
                <th>Lượt</th>
                <th>Hạn mức/ngày</th>
                <th>Đăng nhập gần nhất</th>
                <th>Trạng thái</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className={u.is_active ? '' : 'qt-khoa'}>
                  <td className='qt-ten'>
                    <Avatar
                      userId={u.id}
                      name={u.display_name || u.username}
                      hasAvatar={u.has_avatar}
                      version={u.avatar_version}
                      size={24}
                    />
                    <span>
                      {u.username}
                      {u.display_name && <em> · {u.display_name}</em>}
                    </span>
                  </td>
                  <td>{u.role === 'admin' ? 'Quản trị' : 'Người dùng'}</td>
                  <td>{u.readings_count}</td>
                  <td className='qt-han-muc'>
                    <input
                      type='number'
                      min={0}
                      max={200}
                      defaultValue={u.daily_limit ?? ''}
                      placeholder={`${u.effective_daily_limit}`}
                      title='Bỏ trống = dùng mặc định hệ thống · 0 = khoá bốc bài'
                      onBlur={(e) => {
                        const current = u.daily_limit === null ? '' : String(u.daily_limit)
                        if (e.target.value !== current) void updateDailyLimit(u, e.target.value)
                      }}
                    />
                    <span className='qt-da-dung'>
                      dùng {u.used_today}/{u.effective_daily_limit}
                      {u.daily_limit === null && <em> · mặc định</em>}
                    </span>
                  </td>
                  <td>
                    {u.last_login_at ? formatDateTimeShort(u.last_login_at) : '—'}
                  </td>
                  <td>
                    {!u.is_active
                      ? 'Đã khoá'
                      : u.must_change_password
                        ? 'Chờ đổi mật khẩu'
                        : 'Hoạt động'}
                  </td>
                  <td className='qt-nut'>
                    <button onClick={() => void toggleLock(u)}>
                      {u.is_active ? 'Khoá' : 'Mở'}
                    </button>
                    <button onClick={() => void resetPwd(u)}>Đặt lại MK</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className='ghi-chu qt-rieng-tu'>
          Lưu ý riêng tư: quản trị viên đọc được nội dung bài đọc của người dùng.
          Mỗi lần mở đều được ghi vào nhật ký kiểm toán.
        </p>
      </div>
    </div>
  )
}
