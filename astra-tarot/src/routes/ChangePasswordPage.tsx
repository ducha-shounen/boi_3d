// Ép đổi mật khẩu tạm do quản trị viên cấp, trước khi dùng được app.

import { useState, type FormEvent } from 'react'
import { useAuth } from '../lib/auth'
import { apiJson, LoiApi } from '../lib/http'
import type { NguoiDung } from '../lib/auth'

export function ChangePasswordPage({ batBuoc = false }: { batBuoc?: boolean }) {
  const { capNhatUser, dangXuat } = useAuth()
  const [cu, setCu] = useState('')
  const [moi, setMoi] = useState('')
  const [lai, setLai] = useState('')
  const [loi, setLoi] = useState<string | null>(null)
  const [xong, setXong] = useState(false)
  const [dangGui, setDangGui] = useState(false)

  const guiDi = async (e: FormEvent) => {
    e.preventDefault()
    if (dangGui) return
    if (moi !== lai) {
      setLoi('Hai ô mật khẩu mới chưa khớp nhau.')
      return
    }
    if (moi.length < 8) {
      setLoi('Mật khẩu mới cần ít nhất 8 ký tự.')
      return
    }
    setLoi(null)
    setDangGui(true)
    try {
      const u = await apiJson<NguoiDung>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ old_password: cu, new_password: moi }),
      })
      capNhatUser(u)
      setXong(true)
    } catch (err) {
      setLoi(err instanceof LoiApi ? err.message : 'Không đổi được mật khẩu.')
    } finally {
      setDangGui(false)
    }
  }

  if (xong) {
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
      <form className='auth-card' onSubmit={guiDi}>
        <div className='auth-brand'>Đổi mật khẩu</div>
        <p className='auth-sub'>
          {batBuoc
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
          value={cu}
          onChange={(e) => setCu(e.target.value)}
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
          value={moi}
          onChange={(e) => setMoi(e.target.value)}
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
          value={lai}
          onChange={(e) => setLai(e.target.value)}
          autoComplete='new-password'
          required
        />

        {loi && <div className='auth-loi'>{loi}</div>}

        <button className='auth-cta' type='submit' disabled={dangGui}>
          {dangGui ? 'Đang đổi…' : 'Đổi mật khẩu'}
        </button>

        <button
          type='button'
          className='auth-phu'
          onClick={() => void dangXuat()}
        >
          Đăng xuất
        </button>
      </form>
    </div>
  )
}
