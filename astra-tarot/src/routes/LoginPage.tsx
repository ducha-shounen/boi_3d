// Màn đăng nhập. Không có nút "đăng ký" — tài khoản chỉ do quản trị viên tạo.

import { useState, type FormEvent } from 'react'
import { useAuth } from '../lib/auth'
import { ApiError } from '../lib/http'

export function LoginPage() {
  const { login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setError(null)
    setSubmitting(true)
    try {
      await login(username.trim(), password)
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Không kết nối được máy chủ.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className='auth-wrap'>
      <form className='auth-card' onSubmit={handleSubmit}>
        <div className='auth-brand'>ASTRA</div>
        <p className='auth-sub'>Bộ bài đang chờ. Hãy cho vũ trụ biết bạn là ai.</p>

        <label className='auth-label' htmlFor='u'>
          Tên đăng nhập
        </label>
        <input
          id='u'
          className='auth-input'
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete='username'
          autoCapitalize='none'
          autoCorrect='off'
          autoFocus
          required
        />

        <label className='auth-label' htmlFor='p'>
          Mật khẩu
        </label>
        <input
          id='p'
          className='auth-input'
          type='password'
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete='current-password'
          required
        />

        {error && <div className='auth-loi'>{error}</div>}

        <button
          className='auth-cta'
          type='submit'
          disabled={submitting || !username.trim() || !password}
        >
          {submitting ? 'Đang mở cổng…' : 'Bước vào'}
        </button>

        <p className='auth-ghi-chu'>
          Tài khoản do quản trị viên cấp. Nếu bạn chưa có, hãy liên hệ người
          quản lý hệ thống.
        </p>
      </form>
    </div>
  )
}
