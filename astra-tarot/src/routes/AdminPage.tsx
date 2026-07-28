// Trang quản trị: tạo/khoá/đặt lại mật khẩu người dùng + thống kê vận hành.
//
// Không có tự đăng ký, nên đây là con đường duy nhất để có tài khoản mới.

import { useEffect, useState, type FormEvent } from 'react'
import {
  layDanhSachUser,
  layThongKe,
  resetMatKhau,
  suaUser,
  taoUser,
  type ThongKe,
  type UserAdmin,
} from '../lib/api'

const NGAY = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
})

export function AdminPage() {
  const [users, setUsers] = useState<UserAdmin[]>([])
  const [tk, setTk] = useState<ThongKe | null>(null)
  const [ten, setTen] = useState('')
  const [hienThi, setHienThi] = useState('')
  const [matKhauMoi, setMatKhauMoi] = useState<{ u: string; p: string } | null>(null)
  const [loi, setLoi] = useState<string | null>(null)

  const nap = async () => {
    const [u, t] = await Promise.all([layDanhSachUser(), layThongKe()])
    setUsers(u)
    setTk(t)
  }

  useEffect(() => {
    void nap()
  }, [])

  const them = async (e: FormEvent) => {
    e.preventDefault()
    setLoi(null)
    try {
      const kq = await taoUser({
        username: ten.trim(),
        display_name: hienThi.trim() || undefined,
      })
      setMatKhauMoi({ u: kq.user.username, p: kq.password })
      setTen('')
      setHienThi('')
      await nap()
    } catch (err) {
      setLoi(err instanceof Error ? err.message : 'Không tạo được tài khoản.')
    }
  }

  const doiKhoa = async (u: UserAdmin) => {
    await suaUser(u.id, { is_active: !u.is_active })
    await nap()
  }

  const datLai = async (u: UserAdmin) => {
    if (!confirm(`Đặt lại mật khẩu cho “${u.username}”?`)) return
    const kq = await resetMatKhau(u.id)
    setMatKhauMoi({ u: kq.user.username, p: kq.password })
    await nap()
  }

  // -1 là quy ước "quay về mặc định hệ thống"; 0 nghĩa là khoá bốc bài.
  const doiHanMuc = async (u: UserAdmin, gt: string) => {
    const so = gt.trim() === '' ? -1 : Number(gt)
    if (Number.isNaN(so) || so < -1 || so > 200) return
    await suaUser(u.id, { daily_limit: so })
    await nap()
  }

  return (
    <div className='trang'>
      <div className='trang-trong trang-rong'>
        <h1 className='trang-tieu-de'>Quản trị</h1>

        {tk && (
          <div className='tk-luoi'>
            <div className='tk-o'>
              <div className='tk-so'>{tk.tong_luot}</div>
              <div className='tk-nhan'>lượt xem bài</div>
            </div>
            <div className='tk-o'>
              <div className='tk-so'>{tk.tong_user}</div>
              <div className='tk-nhan'>tài khoản</div>
            </div>
            <div className='tk-o'>
              <div className='tk-so'>{tk.token.ti_le_cache_hit}%</div>
              <div className='tk-nhan'>cache-hit prompt</div>
            </div>
            <div className='tk-o'>
              <div className='tk-so'>${tk.chi_phi_usd_uoc_tinh.toFixed(3)}</div>
              <div className='tk-nhan'>
                chi phí (~${tk.chi_phi_moi_luot_usd.toFixed(5)}/lượt)
              </div>
            </div>
          </div>
        )}

        {tk && tk.top_la.length > 0 && (
          <p className='ghi-chu'>
            Lá hay ra nhất:{' '}
            {tk.top_la.slice(0, 6).map((l) => `${l.name} (${l.n})`).join(' · ')}
          </p>
        )}

        <h2 className='trang-tieu-de-phu'>Tạo tài khoản</h2>
        <form className='qt-form' onSubmit={them}>
          <input
            className='auth-input'
            placeholder='tên đăng nhập'
            value={ten}
            onChange={(e) => setTen(e.target.value)}
            required
          />
          <input
            className='auth-input'
            placeholder='tên hiển thị (tuỳ chọn)'
            value={hienThi}
            onChange={(e) => setHienThi(e.target.value)}
          />
          <button className='auth-cta nut-vua' type='submit' disabled={!ten.trim()}>
            Tạo
          </button>
        </form>
        {loi && <div className='auth-loi'>{loi}</div>}

        {matKhauMoi && (
          <div className='qt-mat-khau'>
            Mật khẩu tạm cho <strong>{matKhauMoi.u}</strong>:{' '}
            <code>{matKhauMoi.p}</code>
            <div className='ghi-chu'>
              Chỉ hiện một lần — hệ thống không lưu bản gốc. Người dùng sẽ bị ép
              đổi ở lần đăng nhập đầu.
            </div>
            <button className='nut-vua' onClick={() => setMatKhauMoi(null)}>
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
                  <td>
                    {u.username}
                    {u.display_name && <em> · {u.display_name}</em>}
                  </td>
                  <td>{u.role === 'admin' ? 'Quản trị' : 'Người dùng'}</td>
                  <td>{u.readings_count}</td>
                  <td className='qt-han-muc'>
                    <input
                      type='number'
                      min={0}
                      max={200}
                      defaultValue={u.daily_limit ?? ''}
                      placeholder={`${u.gioi_han_hieu_luc}`}
                      title='Bỏ trống = dùng mặc định hệ thống · 0 = khoá bốc bài'
                      onBlur={(e) => {
                        const cu = u.daily_limit === null ? '' : String(u.daily_limit)
                        if (e.target.value !== cu) void doiHanMuc(u, e.target.value)
                      }}
                    />
                    <span className='qt-da-dung'>
                      dùng {u.da_dung_hom_nay}/{u.gioi_han_hieu_luc}
                      {u.daily_limit === null && <em> · mặc định</em>}
                    </span>
                  </td>
                  <td>
                    {u.last_login_at ? NGAY.format(new Date(u.last_login_at)) : '—'}
                  </td>
                  <td>
                    {!u.is_active
                      ? 'Đã khoá'
                      : u.must_change_password
                        ? 'Chờ đổi mật khẩu'
                        : 'Hoạt động'}
                  </td>
                  <td className='qt-nut'>
                    <button onClick={() => void doiKhoa(u)}>
                      {u.is_active ? 'Khoá' : 'Mở'}
                    </button>
                    <button onClick={() => void datLai(u)}>Đặt lại MK</button>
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
