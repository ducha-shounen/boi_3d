// Thanh điều hướng góc phải trên.
//
// Trên màn hình hẹp cụm này không xếp ngang được nữa — bảy mục sẽ xuống dòng
// và đè lên bảng kết quả — nên nó thu về một nút ba gạch, bấm vào thì trượt
// vào từ mép phải. Vẫn dùng chung ĐÚNG MỘT danh sách liên kết cho cả hai kích
// thước, chỉ CSS đổi hình dạng, để không bao giờ có hai bản menu lệch nhau.

import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Avatar } from './Avatar'
import { useAuth } from '../lib/auth'

export function NavBar() {
  const { user, logout, avatarDataUrl } = useAuth()
  const location = useLocation()
  const [open, setOpen] = useState(false)

  // Đổi trang thì đóng, nếu không ngăn kéo còn treo lại trên trang mới.
  useEffect(() => setOpen(false), [location.pathname])

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open])

  if (!user) return null

  const isActive = (p: string) =>
    location.pathname === p || (p !== '/' && location.pathname.startsWith(p))
      ? ' nav-dang'
      : ''

  // Bấm đúng mục đang mở thì pathname không đổi nên effect ở trên không chạy —
  // vẫn phải đóng bằng tay.
  const close = () => setOpen(false)

  return (
    <>
      <button
        className={`nav-ba-gach${open ? ' nav-ba-gach-mo' : ''}`}
        aria-label={open ? 'Đóng điều hướng' : 'Mở điều hướng'}
        aria-expanded={open}
        aria-controls='nav-chinh'
        onClick={() => setOpen((v) => !v)}
      >
        <span />
        <span />
        <span />
      </button>

      <div
        className={`nav-nen${open ? ' nav-nen-hien' : ''}`}
        onClick={close}
        aria-hidden='true'
      />

      <nav id='nav-chinh' className={`ui nav${open ? ' nav-mo' : ''}`}>
        <Link className={`nav-link${isActive('/')}`} to='/' onClick={close}>
          Bộ bài
        </Link>
        <Link
          className={`nav-link${isActive('/history')}`}
          to='/history'
          onClick={close}
        >
          Lịch sử
        </Link>
        <Link className={`nav-link${isActive('/rank')}`} to='/rank' onClick={close}>
          Xếp hạng
        </Link>
        <Link className={`nav-link${isActive('/account')}`} to='/account' onClick={close}>
          Tài khoản
        </Link>
        {user.role === 'admin' && (
          <Link
            className={`nav-link${isActive('/admin')}`}
            to='/admin'
            onClick={close}
          >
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
    </>
  )
}
