// Vỏ ứng dụng: router + trạng thái đăng nhập. Phần 3D nằm trong RitualPage.
//
// Không cố giữ <Canvas> mounted xuyên route: ShuffleDeck/TarotCard/DrawnCard
// đều đã .dispose() geometry, material và texture khi unmount, nên remount là
// an toàn — không đáng đánh đổi lấy một tầng gián tiếp phức tạp.

import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import type { ReactNode } from 'react'
import { ForcedPasswordGate } from './components/ForcedPasswordGate'
import { HeaderBackdrop } from './components/HeaderBackdrop'
import { NavBar } from './components/NavBar'
import { AuthProvider, useAuth } from './lib/auth'
import { LoginPage } from './routes/LoginPage'
import { RitualPage } from './routes/RitualPage'
import { AccountPage } from './routes/AccountPage'
import { RankPage } from './routes/RankPage'
import { HistoryPage, ReadingDetailPage } from './routes/HistoryPage'
import { AdminPage } from './routes/AdminPage'
import './index.css'

function LoadingScreen() {
  return (
    <div className='auth-wrap'>
      <div className='auth-card'>
        <div className='summary-waiting'>
          <span className='orbit' /> Đang mở cổng…
        </div>
      </div>
    </div>
  )
}

function BaoVe({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth()
  if (isLoading) return <LoadingScreen />
  if (!user) return <Navigate to='/login' replace />
  return <>{children}</>
}

function Khung() {
  const { user, isLoading } = useAuth()

  // Cổng đổi mật khẩu tạm nằm NGOÀI <Routes>. Không đường dẫn nào trỏ tới nó
  // thì cũng không thể sinh vòng chuyển hướng, và URL đang đứng được giữ nguyên
  // — đổi xong là trang bên dưới hiện ra, khỏi tải lại.
  if (!isLoading && user?.must_change_password) {
    return (
      <>
        <HeaderBackdrop />
        <ForcedPasswordGate />
      </>
    )
  }

  return (
    <>
      <HeaderBackdrop />

      <div className='ui top'>
        <div className='brand'>ASTRA</div>
        <div className='sub'>The Cosmos Deck · 78 Cards</div>
      </div>

      {user && <NavBar />}

      <Routes>
        <Route
          path='/'
          element={
            <BaoVe>
              <RitualPage />
            </BaoVe>
          }
        />
        <Route
          path='/login'
          element={
            isLoading ? <LoadingScreen /> : user ? <Navigate to='/' replace /> : <LoginPage />
          }
        />
        <Route
          path='/account'
          element={
            <BaoVe>
              <AccountPage />
            </BaoVe>
          }
        />
        <Route
          path='/rank'
          element={
            <BaoVe>
              <RankPage />
            </BaoVe>
          }
        />
        {/* Liên kết cũ. Navigate trần, KHÔNG bọc BaoVe — bọc vào là thành cạnh
            quay ngược trong đồ thị định tuyến và sinh vòng lặp. */}
        <Route path='/profile' element={<Navigate to='/account?tab=tarot' replace />} />
        <Route
          path='/change-password'
          element={<Navigate to='/account?tab=security' replace />}
        />
        <Route
          path='/history'
          element={
            <BaoVe>
              <HistoryPage />
            </BaoVe>
          }
        />
        <Route
          path='/history/:id'
          element={
            <BaoVe>
              <ReadingDetailPage />
            </BaoVe>
          }
        />
        <Route
          path='/admin'
          element={
            <BaoVe>
              {user?.role === 'admin' ? <AdminPage /> : <Navigate to='/' replace />}
            </BaoVe>
          }
        />
        <Route path='*' element={<Navigate to='/' replace />} />
      </Routes>
    </>
  )
}

export default function App() {
  return (
    <div className='app'>
      <BrowserRouter>
        <AuthProvider>
          <Khung />
        </AuthProvider>
      </BrowserRouter>
    </div>
  )
}
