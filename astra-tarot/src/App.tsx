// Vỏ ứng dụng: router + trạng thái đăng nhập. Phần 3D nằm trong RitualPage.
//
// Không cố giữ <Canvas> mounted xuyên route: ShuffleDeck/TarotCard/DrawnCard
// đều đã .dispose() geometry, material và texture khi unmount, nên remount là
// an toàn — không đáng đánh đổi lấy một tầng gián tiếp phức tạp.

import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import type { ReactNode } from 'react'
import { HeaderNen } from './components/HeaderNen'
import { NavBar } from './components/NavBar'
import { AuthProvider, useAuth } from './lib/auth'
import { LoginPage } from './routes/LoginPage'
import { ChangePasswordPage } from './routes/ChangePasswordPage'
import { RitualPage } from './routes/RitualPage'
import { ProfilePage } from './routes/ProfilePage'
import { HistoryPage, ReadingDetailPage } from './routes/HistoryPage'
import { AdminPage } from './routes/AdminPage'
import './index.css'

function DangTai() {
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
  const { user, dangTai } = useAuth()
  if (dangTai) return <DangTai />
  if (!user) return <Navigate to='/dang-nhap' replace />
  if (user.must_change_password) return <Navigate to='/doi-mat-khau' replace />
  return <>{children}</>
}

function Khung() {
  const { user, dangTai } = useAuth()

  return (
    <>
      <HeaderNen />

      <div className='ui top'>
        <div className='brand'>ASTRA</div>
        <div className='sub'>The Cosmos Deck · 78 Cards</div>
      </div>

      {user && !user.must_change_password && <NavBar />}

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
          path='/dang-nhap'
          element={
            dangTai ? <DangTai /> : user ? <Navigate to='/' replace /> : <LoginPage />
          }
        />
        <Route
          path='/doi-mat-khau'
          element={
            dangTai ? (
              <DangTai />
            ) : user ? (
              <ChangePasswordPage batBuoc={user.must_change_password} />
            ) : (
              <Navigate to='/dang-nhap' replace />
            )
          }
        />
        <Route
          path='/ho-so'
          element={
            <BaoVe>
              <ProfilePage />
            </BaoVe>
          }
        />
        <Route
          path='/lich-su'
          element={
            <BaoVe>
              <HistoryPage />
            </BaoVe>
          }
        />
        <Route
          path='/lich-su/:id'
          element={
            <BaoVe>
              <ReadingDetailPage />
            </BaoVe>
          }
        />
        <Route
          path='/quan-tri'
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
