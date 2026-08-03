// Form đổi mật khẩu, dùng ở hai nơi: cổng ép đổi lần đầu (ForcedPasswordGate)
// và tab Bảo mật của trang Tài khoản.
//
// Chỉ dùng class auth-* nên nó chạy đúng cả trong .auth-card lẫn trong .trang-trong,
// không cần thêm CSS riêng cho từng chỗ.

import { useState, type FormEvent } from 'react'
import { useAuth, type User } from '../lib/auth'
import { apiJson, ApiError } from '../lib/http'

export type PasswordFormProps = {
  /** true khi đây là lần đổi bắt buộc — chỉ đổi câu chữ mô tả. */
  required?: boolean
  onDone?: () => void
}

export function PasswordForm({ required = false, onDone }: PasswordFormProps) {
  const { setUser } = useAuth()
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return
    if (newPassword !== confirmPassword) {
      setError('Hai ô mật khẩu mới chưa khớp nhau.')
      return
    }
    if (newPassword.length < 8) {
      setError('Mật khẩu mới cần ít nhất 8 ký tự.')
      return
    }
    setError(null)
    setMessage(null)
    setSubmitting(true)
    try {
      const u = await apiJson<User>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
      })
      setOldPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setMessage('Đã đổi mật khẩu. Các thiết bị khác sẽ cần đăng nhập lại.')
      // setUser cuối cùng: must_change_password chuyển sang false làm cổng ép đổi
      // biến mất, component này cũng unmount theo.
      setUser(u)
      onDone?.()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không đổi được mật khẩu.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <p className='auth-sub'>
        {required
          ? 'Mật khẩu hiện tại là mật khẩu tạm do quản trị viên cấp. Hãy đặt một mật khẩu của riêng bạn trước khi bắt đầu.'
          : 'Đặt lại mật khẩu cho tài khoản của bạn.'}
      </p>

      <label className='auth-label' htmlFor='mk-hien-tai'>
        Mật khẩu hiện tại
      </label>
      <input
        id='mk-hien-tai'
        className='auth-input'
        type='password'
        value={oldPassword}
        onChange={(e) => setOldPassword(e.target.value)}
        autoComplete='current-password'
        required
      />

      <label className='auth-label' htmlFor='mk-moi'>
        Mật khẩu mới
      </label>
      <input
        id='mk-moi'
        className='auth-input'
        type='password'
        value={newPassword}
        onChange={(e) => setNewPassword(e.target.value)}
        autoComplete='new-password'
        required
      />

      <label className='auth-label' htmlFor='mk-lai'>
        Nhập lại mật khẩu mới
      </label>
      <input
        id='mk-lai'
        className='auth-input'
        type='password'
        value={confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)}
        autoComplete='new-password'
        required
      />

      {error && <div className='auth-loi'>{error}</div>}
      {message && <p className='ghi-chu'>{message}</p>}

      <button className='auth-cta' type='submit' disabled={submitting}>
        {submitting ? 'Đang đổi…' : 'Đổi mật khẩu'}
      </button>
    </form>
  )
}
