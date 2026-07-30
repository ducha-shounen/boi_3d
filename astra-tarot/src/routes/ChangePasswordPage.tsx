// Ép đổi mật khẩu tạm do quản trị viên cấp, trước khi dùng được app.

import { useState, type FormEvent } from 'react'
import { useAuth } from '../lib/auth'
import { apiJson, ApiError } from '../lib/http'
import type { User } from '../lib/auth'

export function ChangePasswordPage({ required = false }: { required?: boolean }) {
  const { setUser, logout } = useAuth()
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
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
    setSubmitting(true)
    try {
      const u = await apiJson<User>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
      })
      setUser(u)
      setDone(true)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không đổi được mật khẩu.')
    } finally {
      setSubmitting(false)
    }
  }

  if (done) {
    return (
      <div className='auth-wrap'>
        <div className='auth-card'>
          <div className='auth-brand'>Xong rồi</div>
          <p className='auth-sub'>
            Mật khẩu đã đổi. Các thiết bị khác sẽ cần đăng nhập lại.
          </p>
          <button className='auth-cta' onClick={() => window.location.assign('/')}>
            Về với bộ bài
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className='auth-wrap'>
      <form className='auth-card' onSubmit={handleSubmit}>
        <div className='auth-brand'>Đổi mật khẩu</div>
        <p className='auth-sub'>
          {required
            ? 'Mật khẩu hiện tại là mật khẩu tạm do quản trị viên cấp. Hãy đặt một mật khẩu của riêng bạn trước khi bắt đầu.'
            : 'Đặt lại mật khẩu cho tài khoản của bạn.'}
        </p>

        <label className='auth-label' htmlFor='c'>
          Mật khẩu hiện tại
        </label>
        <input
          id='c'
          className='auth-input'
          type='password'
          value={oldPassword}
          onChange={(e) => setOldPassword(e.target.value)}
          autoComplete='current-password'
          autoFocus
          required
        />

        <label className='auth-label' htmlFor='m'>
          Mật khẩu mới
        </label>
        <input
          id='m'
          className='auth-input'
          type='password'
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          autoComplete='new-password'
          required
        />

        <label className='auth-label' htmlFor='l'>
          Nhập lại mật khẩu mới
        </label>
        <input
          id='l'
          className='auth-input'
          type='password'
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          autoComplete='new-password'
          required
        />

        {error && <div className='auth-loi'>{error}</div>}

        <button className='auth-cta' type='submit' disabled={submitting}>
          {submitting ? 'Đang đổi…' : 'Đổi mật khẩu'}
        </button>

        <button
          type='button'
          className='auth-phu'
          onClick={() => void logout()}
        >
          Đăng xuất
        </button>
      </form>
    </div>
  )
}
