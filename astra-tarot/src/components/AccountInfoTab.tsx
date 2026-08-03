// Tab "Thông tin": ảnh đại diện và tên hiển thị.
//
// Tên ở đây là users.display_name — cùng chỗ mà thanh điều hướng, trang quản trị
// và ngữ cảnh gửi cho LLM đọc, nên sửa xong là mọi nơi đổi theo.

import { useRef, useState } from 'react'
import { Avatar } from './Avatar'
import { deleteMyAvatar, putMyAvatar, updateAccount } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fileToAvatarDataUrl } from '../lib/avatar'
import { clearCachedAvatar, writeCachedAvatar } from '../lib/avatarCache'
import { ApiError } from '../lib/http'

export function AccountInfoTab() {
  const { user, avatarDataUrl, setUser } = useAuth()
  const fileRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(user?.display_name ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  if (!user) return null

  const fail = (e: unknown, fallback: string) => {
    setError(e instanceof ApiError || e instanceof Error ? e.message : fallback)
  }

  const pickAvatar = async (file: File) => {
    setError(null)
    setMessage(null)
    setBusy(true)
    try {
      const dataUrl = await fileToAvatarDataUrl(file)
      const u = await putMyAvatar(dataUrl)
      // Ghi cache TRƯỚC setUser: effect trong AuthProvider sẽ thấy version mới
      // đã có sẵn trong localStorage và không gọi lại API.
      writeCachedAvatar(u.id, u.avatar_version, dataUrl)
      setUser(u)
      setMessage('Đã cập nhật ảnh đại diện.')
    } catch (e) {
      fail(e, 'Không tải được ảnh lên.')
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const removeAvatar = async () => {
    setError(null)
    setMessage(null)
    setBusy(true)
    try {
      const u = await deleteMyAvatar()
      clearCachedAvatar()
      setUser(u)
      setMessage('Đã gỡ ảnh đại diện.')
    } catch (e) {
      fail(e, 'Không gỡ được ảnh.')
    } finally {
      setBusy(false)
    }
  }

  const saveName = async () => {
    setError(null)
    setMessage(null)
    setBusy(true)
    try {
      setUser(await updateAccount({ display_name: name.trim() || null }))
      setMessage('Đã lưu tên hiển thị.')
    } catch (e) {
      fail(e, 'Không lưu được tên.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className='tk-anh'>
        <Avatar
          userId={user.id}
          name={user.display_name || user.username}
          hasAvatar={user.has_avatar}
          version={user.avatar_version}
          dataUrl={avatarDataUrl}
          size={96}
        />
        <div className='hang-nut'>
          <input
            ref={fileRef}
            type='file'
            accept='image/*'
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void pickAvatar(f)
            }}
          />
          <button
            type='button'
            className='nut-vua'
            disabled={busy}
            onClick={() => fileRef.current?.click()}
          >
            {user.has_avatar ? 'Đổi ảnh' : 'Tải ảnh lên'}
          </button>
          {user.has_avatar && (
            <button
              type='button'
              className='nut-vua'
              disabled={busy}
              onClick={() => void removeAvatar()}
            >
              Gỡ ảnh
            </button>
          )}
        </div>
      </div>
      <p className='ghi-chu'>
        Ảnh được cắt vuông và thu về 128px trước khi gửi đi, nên chọn ảnh nào cũng được.
      </p>

      <div className='form-luoi tk-khoi'>
        <label className='o o-rong'>
          <span>Tên hiển thị</span>
          <input
            value={name}
            maxLength={120}
            onChange={(e) => setName(e.target.value)}
            placeholder='Vũ trụ nên gọi bạn là gì?'
          />
        </label>
      </div>

      <div className='hang-nut'>
        <button
          className='auth-cta nut-vua'
          disabled={busy}
          onClick={() => void saveName()}
        >
          {busy ? 'Đang lưu…' : 'Lưu tên'}
        </button>
        {message && <span className='ghi-chu'>{message}</span>}
      </div>

      {error && <div className='auth-loi'>{error}</div>}

      <div className='form-luoi tk-khoi'>
        <label className='o'>
          <span>Tên đăng nhập</span>
          <input value={user.username} disabled />
        </label>
        <label className='o'>
          <span>Vai trò</span>
          <input value={user.role === 'admin' ? 'Quản trị viên' : 'Người dùng'} disabled />
        </label>
      </div>
    </>
  )
}
