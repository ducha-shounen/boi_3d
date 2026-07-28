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
  datCallbackHetPhien,
  datToken,
  lamMoiPhien,
  layPhienGanNhat,
} from './http'

export type NguoiDung = {
  id: string
  username: string
  role: 'admin' | 'user'
  display_name: string | null
  must_change_password: boolean
  is_active: boolean
}

type PhienOut = {
  access_token: string
  expires_in: number
  user: NguoiDung
}

type BoiCanh = {
  user: NguoiDung | null
  dangTai: boolean
  dangNhap: (username: string, password: string) => Promise<void>
  dangXuat: () => Promise<void>
  capNhatUser: (u: NguoiDung) => void
}

const Ctx = createContext<BoiCanh | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<NguoiDung | null>(null)
  const [dangTai, setDangTai] = useState(true)

  // Khôi phục phiên khi mở lại trang.
  //
  // Phải đi qua `lamMoiPhien()` chứ KHÔNG gọi thẳng /auth/refresh: hàm đó có
  // khoá single-flight. <StrictMode> chạy effect này hai lần ở dev, mà refresh
  // token thì xoay vòng — gọi thẳng sẽ khiến lần hai gửi lại token đã dùng,
  // server coi là bị đánh cắp và thu hồi cả phiên.
  useEffect(() => {
    let huy = false
    ;(async () => {
      const ok = await lamMoiPhien()
      if (huy) return
      if (ok) {
        const p = layPhienGanNhat<PhienOut>()
        if (p) setUser(p.user)
      } else {
        datToken(null)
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
    datCallbackHetPhien(() => setUser(null))
    return () => datCallbackHetPhien(null)
  }, [])

  const dangNhap = useCallback(async (username: string, password: string) => {
    const p = await apiJson<PhienOut>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
      boQuaLamMoi: true,
    })
    datToken(p.access_token)
    setUser(p.user)
  }, [])

  const dangXuat = useCallback(async () => {
    try {
      await apiJson<void>('/auth/logout', { method: 'POST' })
    } catch {
      // đăng xuất phía client vẫn phải xảy ra dù server có lỗi
    }
    datToken(null)
    setUser(null)
  }, [])

  const giaTri = useMemo<BoiCanh>(
    () => ({ user, dangTai, dangNhap, dangXuat, capNhatUser: setUser }),
    [user, dangTai, dangNhap, dangXuat],
  )

  return <Ctx.Provider value={giaTri}>{children}</Ctx.Provider>
}

export function useAuth(): BoiCanh {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useAuth phải nằm trong <AuthProvider>')
  return ctx
}
