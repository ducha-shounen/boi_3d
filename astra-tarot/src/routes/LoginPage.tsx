// Màn đăng nhập. Không có nút "đăng ký" — tài khoản chỉ do quản trị viên tạo.

import { useState, type FormEvent } from 'react'
import { useAuth } from '../lib/auth'
import { LoiApi } from '../lib/http'

export function LoginPage() {
  const { dangNhap } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loi, setLoi] = useState<string | null>(null)
  const [dangGui, setDangGui] = useState(false)

  const guiDi = async (e: FormEvent) => {
    e.preventDefault()
    if (dangGui) return
    setLoi(null)
    setDangGui(true)
    try {
      await dangNhap(username.trim(), password)
    } catch (err) {
      setLoi(
        err instanceof LoiApi ? err.message : 'Không kết nối được máy chủ.',
      )
    } finally {
      setDangGui(false)
    }
  }

  return (
    <div className='auth-wrap'>
      <form className='auth-card' onSubmit={guiDi}>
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

        {loi && <div className='auth-loi'>{loi}</div>}

        <button
          className='auth-cta'
          type='submit'
          disabled={dangGui || !username.trim() || !password}
        >
          {dangGui ? 'Đang mở cổng…' : 'Bước vào'}
        </button>

        <p className='auth-ghi-chu'>
          Tài khoản do quản trị viên cấp. Nếu bạn chưa có, hãy liên hệ người
          quản lý hệ thống.
        </p>
      </form>
    </div>
  )
}
