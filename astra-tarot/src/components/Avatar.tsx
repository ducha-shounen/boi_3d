// Ảnh đại diện. Ba nguồn, theo thứ tự ưu tiên:
//   1. dataUrl  — ảnh của chính mình, đã nằm sẵn trong localStorage
//   2. endpoint /users/{id}/avatar — ảnh người khác, trình duyệt tự cache
//   3. chữ cái đầu trên nền màu sinh từ tên

import { useEffect, useState } from 'react'
import { avatarSeed, avatarUrl } from '../lib/avatar'

export type AvatarProps = {
  userId: string
  /** display_name || username — cũng là hạt giống của màu nền. */
  name: string
  hasAvatar?: boolean
  version?: number
  dataUrl?: string | null
  size?: number
}

export function Avatar({
  userId,
  name,
  hasAvatar = false,
  version = 0,
  dataUrl = null,
  size = 32,
}: AvatarProps) {
  const [failed, setFailed] = useState(false)

  // Ảnh đổi thì cho phép thử lại — nếu không, một lần 404 sẽ khoá luôn ô này.
  useEffect(() => setFailed(false), [userId, version, dataUrl])

  const style = { width: size, height: size }

  if (dataUrl) {
    return <img className='avatar' style={style} src={dataUrl} alt='' />
  }

  if (hasAvatar && !failed) {
    return (
      <img
        className='avatar'
        style={style}
        src={avatarUrl(userId, version)}
        alt=''
        loading='lazy'
        // Vừa xoá ảnh mà trang chưa tải lại thì ảnh 404 — hạ về chữ cái đầu chứ
        // không để lại ô vỡ.
        onError={() => setFailed(true)}
      />
    )
  }

  const { initial, hue } = avatarSeed(name)
  return (
    <span
      className='avatar avatar-chu'
      style={{
        ...style,
        background: `hsl(${hue} 42% 62%)`,
        fontSize: Math.round(size * 0.46),
      }}
      aria-hidden='true'
    >
      {initial}
    </span>
  )
}
