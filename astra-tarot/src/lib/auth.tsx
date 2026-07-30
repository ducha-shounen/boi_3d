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
}

const Ctx = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setDangTai] = useState(true)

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
        if (p) setUser(p.user)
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
  }, [])

  const giaTri = useMemo<AuthContextValue>(
    () => ({ user, isLoading, login, logout, setUser: setUser }),
    [user, isLoading, login, logout],
  )

  return <Ctx.Provider value={giaTri}>{children}</Ctx.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useAuth phải nằm trong <AuthProvider>')
  return ctx
}
