// Trạng thái đăng nhập dùng chung cho cả app.
//
// Access token nằm TRONG RAM (module http.ts), không vào localStorage. Khi tải
// lại trang, ta gọi /auth/refresh một lần: cookie HttpOnly còn hạn thì lấy
// được token mới, người dùng không phải đăng nhập lại.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { clearCachedAvatar, readCachedAvatar, writeCachedAvatar } from './avatarCache'
import {
  apiJson,
  setSessionExpiredCallback,
  setToken,
  refreshSession,
  getLastSession,
} from './http'

export type User = {
  id: string
  username: string
  role: 'admin' | 'user'
  display_name: string | null
  must_change_password: boolean
  is_active: boolean
  /** Tăng mỗi lần đổi ảnh — lệch với số đang cache thì mới đi tải ảnh mới. */
  avatar_version: number
  has_avatar: boolean
}

type SessionResponse = {
  access_token: string
  expires_in: number
  user: User
}

type AuthContextValue = {
  user: User | null
  isLoading: boolean
  login: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>
  setUser: (u: User) => void
  /** Ảnh đại diện của chính mình, dạng data URI. null = chưa có hoặc chưa tải xong. */
  avatarDataUrl: string | null
}

const Ctx = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setDangTai] = useState(true)
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(null)

  // Phải qua `refreshSession()` (có khoá single-flight) chứ không gọi thẳng
  // /auth/refresh: <StrictMode> chạy effect hai lần, mà refresh token xoay vòng
  // — lần hai gửi lại token đã dùng thì server coi là bị đánh cắp, thu hồi phiên.
  useEffect(() => {
    let huy = false
    ;(async () => {
      const ok = await refreshSession()
      if (huy) return
      if (ok) {
        const p = getLastSession<SessionResponse>()
        if (p) {
          setUser(p.user)
          // Nạp ảnh từ cache NGAY tại đây, cùng nhịp render với setUser: nếu để
          // effect bên dưới lo thì có đúng một lần render mà <Avatar> chưa có
          // dataUrl và đi xin ảnh qua mạng — request ấy lập tức bị huỷ.
          if (p.user.has_avatar) {
            setAvatarDataUrl(readCachedAvatar(p.user.id, p.user.avatar_version))
          }
        }
      } else {
        setToken(null)
        setUser(null)
      }
      setDangTai(false)
    })()
    return () => {
      huy = true
    }
  }, [])

  // Khi phiên chết hẳn giữa chừng, đá về trạng thái chưa đăng nhập.
  useEffect(() => {
    setSessionExpiredCallback(() => setUser(null))
    return () => setSessionExpiredCallback(null)
  }, [])

  // Ảnh đại diện đi theo ba giá trị này chứ không theo cả object `user`: mỗi lần
  // setUser tạo object mới, bám vào nó thì effect chạy lại vô ích.
  const userId = user?.id ?? null
  const avatarVersion = user?.avatar_version ?? 0
  const hasAvatar = user?.has_avatar ?? false

  useEffect(() => {
    if (!userId || !hasAvatar) {
      setAvatarDataUrl(null)
      if (userId && !hasAvatar) clearCachedAvatar()
      return
    }

    const cached = readCachedAvatar(userId, avatarVersion)
    if (cached) {
      setAvatarDataUrl(cached)
      return
    }

    let huy = false
    void (async () => {
      try {
        const r = await apiJson<{ data_url: string; version: number }>('/me/avatar')
        if (huy) return
        writeCachedAvatar(userId, r.version, r.data_url)
        setAvatarDataUrl(r.data_url)
      } catch {
        if (!huy) setAvatarDataUrl(null)
      }
    })()
    return () => {
      huy = true
    }
  }, [userId, avatarVersion, hasAvatar])

  const login = useCallback(async (username: string, password: string) => {
    const p = await apiJson<SessionResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
      skipRefresh: true,
    })
    setToken(p.access_token)
    setUser(p.user)
  }, [])

  const logout = useCallback(async () => {
    try {
      await apiJson<void>('/auth/logout', { method: 'POST' })
    } catch {
      // đăng xuất phía client vẫn phải xảy ra dù server có lỗi
    }
    setToken(null)
    setUser(null)
    clearCachedAvatar()
  }, [])

  const giaTri = useMemo<AuthContextValue>(
    () => ({ user, isLoading, login, logout, setUser, avatarDataUrl }),
    [user, isLoading, login, logout, avatarDataUrl],
  )

  return <Ctx.Provider value={giaTri}>{children}</Ctx.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useAuth phải nằm trong <AuthProvider>')
  return ctx
}
