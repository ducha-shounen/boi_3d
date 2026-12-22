// Thanh điều hướng: góc phải trên ở desktop, thanh tab ở đáy trên điện thoại.
// Dùng chung ĐÚNG MỘT danh sách liên kết cho cả hai kích thước, chỉ CSS đổi
// hình dạng, để không bao giờ có hai bản menu lệch nhau. Trên điện thoại,
// tên / Quản trị / Đăng xuất bị CSS ẩn đi — chúng có ở trang Tài khoản.

import { Link, useLocation } from 'react-router-dom'
import { Avatar } from './Avatar'
import { useAuth } from '../lib/auth'

export function NavBar() {
  const { user, logout, avatarDataUrl } = useAuth()
  const location = useLocation()

  if (!user) return null

  const isActive = (p: string) =>
    location.pathname === p || (p !== '/' && location.pathname.startsWith(p))
      ? ' nav-dang'
      : ''

  return (
    <nav className='ui nav'>
      <Link className={`nav-link${isActive('/')}`} to='/'>
        Bộ bài
      </Link>
      <Link className={`nav-link${isActive('/history')}`} to='/history'>
        Lịch sử
      </Link>
      <Link className={`nav-link${isActive('/rank')}`} to='/rank'>
        Xếp hạng
      </Link>
      <Link className={`nav-link${isActive('/account')}`} to='/account'>
        Tài khoản
      </Link>
      {user.role === 'admin' && (
        <Link className={`nav-link nav-quan-tri${isActive('/admin')}`} to='/admin'>
          Quản trị
        </Link>
      )}
      <span className='nav-ten'>
        <Avatar
          userId={user.id}
          name={user.display_name || user.username}
          hasAvatar={user.has_avatar}
          version={user.avatar_version}
          dataUrl={avatarDataUrl}
          size={22}
        />
        {user.display_name || user.username}
      </span>
      <button className='nav-link nav-nut' onClick={() => void logout()}>
        Đăng xuất
      </button>
    </nav>
  )
}
