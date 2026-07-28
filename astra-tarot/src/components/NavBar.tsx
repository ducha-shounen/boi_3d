// Thanh điều hướng góc phải trên.
//
// Trên màn hình hẹp cụm này không xếp ngang được nữa — bảy mục sẽ xuống dòng
// và đè lên bảng kết quả — nên nó thu về một nút ba gạch, bấm vào thì trượt
// vào từ mép phải. Vẫn dùng chung ĐÚNG MỘT danh sách liên kết cho cả hai kích
// thước, chỉ CSS đổi hình dạng, để không bao giờ có hai bản menu lệch nhau.

import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'

export function NavBar() {
  const { user, dangXuat } = useAuth()
  const loc = useLocation()
  const [mo, setMo] = useState(false)

  // Đổi trang thì đóng, nếu không ngăn kéo còn treo lại trên trang mới.
  useEffect(() => setMo(false), [loc.pathname])

  useEffect(() => {
    if (!mo) return
    const phim = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMo(false)
    }
    window.addEventListener('keydown', phim)
    return () => window.removeEventListener('keydown', phim)
  }, [mo])

  if (!user) return null

  const dang = (p: string) =>
    loc.pathname === p || (p !== '/' && loc.pathname.startsWith(p))
      ? ' nav-dang'
      : ''

  // Bấm đúng mục đang mở thì pathname không đổi nên effect ở trên không chạy —
  // vẫn phải đóng bằng tay.
  const dong = () => setMo(false)

  return (
    <>
      <button
        className={`nav-ba-gach${mo ? ' nav-ba-gach-mo' : ''}`}
        aria-label={mo ? 'Đóng điều hướng' : 'Mở điều hướng'}
        aria-expanded={mo}
        aria-controls='nav-chinh'
        onClick={() => setMo((v) => !v)}
      >
        <span />
        <span />
        <span />
      </button>

      <div
        className={`nav-nen${mo ? ' nav-nen-hien' : ''}`}
        onClick={dong}
        aria-hidden='true'
      />

      <nav id='nav-chinh' className={`ui nav${mo ? ' nav-mo' : ''}`}>
        <Link className={`nav-link${dang('/')}`} to='/' onClick={dong}>
          Bộ bài
        </Link>
        <Link
          className={`nav-link${dang('/lich-su')}`}
          to='/lich-su'
          onClick={dong}
        >
          Lịch sử
        </Link>
        <Link className={`nav-link${dang('/ho-so')}`} to='/ho-so' onClick={dong}>
          Hồ sơ
        </Link>
        <Link
          className={`nav-link${dang('/doi-mat-khau')}`}
          to='/doi-mat-khau'
          onClick={dong}
        >
          Đổi mật khẩu
        </Link>
        {user.role === 'admin' && (
          <Link
            className={`nav-link${dang('/quan-tri')}`}
            to='/quan-tri'
            onClick={dong}
          >
            Quản trị
          </Link>
        )}
        <span className='nav-ten'>{user.display_name || user.username}</span>
        <button className='nav-link nav-nut' onClick={() => void dangXuat()}>
          Đăng xuất
        </button>
      </nav>
    </>
  )
}
