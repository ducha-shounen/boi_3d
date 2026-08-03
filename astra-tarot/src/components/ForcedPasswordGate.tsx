// Cổng ép đổi mật khẩu tạm do quản trị viên cấp.
//
// Đây KHÔNG phải một route: App.tsx render nó thay cho toàn bộ <Routes>. Không
// có đường dẫn nào trỏ tới nó thì cũng không thể có vòng chuyển hướng, và URL
// người dùng đang đứng được giữ nguyên — đổi xong là hiện ra đúng trang đó.

import { PasswordForm } from './PasswordForm'
import { useAuth } from '../lib/auth'

export function ForcedPasswordGate() {
  const { logout } = useAuth()

  return (
    <div className='auth-wrap'>
      <div className='auth-card'>
        <div className='auth-brand'>Đổi mật khẩu</div>
        <PasswordForm required />
        <button type='button' className='auth-phu' onClick={() => void logout()}>
          Đăng xuất
        </button>
      </div>
    </div>
  )
}
