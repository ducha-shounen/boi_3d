// Trang Tài khoản — gộp ba thứ trước đây nằm rải rác: ảnh/tên hiển thị, đổi mật
// khẩu, và hồ sơ tarot.
//
// Tab lưu trong query string nên /profile và /change-password cũ chuyển hướng
// thẳng vào đúng tab, và nút Back của trình duyệt vẫn chạy đúng.

import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AccountInfoTab } from '../components/AccountInfoTab'
import { PasswordForm } from '../components/PasswordForm'
import { TarotProfileTab } from '../components/TarotProfileTab'
import { useAuth } from '../lib/auth'
import {
  getMemory,
  getProfile,
  getProfileOptions,
  type Memory,
  type Profile,
  type ProfileOptions,
} from '../lib/api'

type Tab = 'info' | 'security' | 'tarot'

const TABS: { key: Tab; label: string }[] = [
  { key: 'info', label: 'Thông tin' },
  { key: 'security', label: 'Bảo mật' },
  { key: 'tarot', label: 'Hồ sơ tarot' },
]

const EMPTY_PROFILE: Profile = {
  birth_date: null,
  birth_time: null,
  birth_place: null,
  gender: null,
  pronoun_pair: null,
  relationship_status: null,
  occupation: null,
  focus_areas: [],
  avoid_topics: [],
  tone_pref: 'warm',
  depth_pref: 'medium',
  belief_stance: 'reflective',
  notes: null,
}

export function AccountPage() {
  const { user, logout } = useAuth()
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab')
  const tab: Tab = TABS.some((t) => t.key === raw) ? (raw as Tab) : 'info'

  const [profile, setProfile] = useState<Profile>(EMPTY_PROFILE)
  const [options, setOptions] = useState<ProfileOptions | null>(null)
  const [memory, setMemory] = useState<Memory | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Nạp một lần ở đây thay vì trong từng tab: chuyển tab qua lại không gọi lại API.
  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const [o, h, k] = await Promise.all([getProfileOptions(), getProfile(), getMemory()])
        if (!alive) return
        setOptions(o)
        setProfile({ ...EMPTY_PROFILE, ...h })
        setMemory(k)
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Không tải được hồ sơ.')
      }
    })()
    return () => {
      alive = false
    }
  }, [])

  return (
    <div className='trang'>
      <div className='trang-trong'>
        <h1 className='trang-tieu-de'>Tài khoản</h1>

        <div className='chip-hang tk-tab' role='tablist'>
          {TABS.map((t) => (
            <button
              key={t.key}
              type='button'
              role='tab'
              aria-selected={tab === t.key}
              className={`chip${tab === t.key ? ' chip-chon' : ''}`}
              onClick={() => setParams({ tab: t.key }, { replace: true })}
            >
              {t.label}
            </button>
          ))}
        </div>

        {error && <div className='auth-loi'>{error}</div>}

        {tab === 'info' && <AccountInfoTab />}
        {tab === 'security' && (
          <div className='tk-bao-mat'>
            <PasswordForm />
          </div>
        )}
        {tab === 'tarot' && (
          <TarotProfileTab
            profile={profile}
            options={options}
            memory={memory}
            onProfileChange={setProfile}
            onMemoryChange={setMemory}
          />
        )}

        {/* Thanh tab đáy trên điện thoại không có chỗ cho hai mục này. */}
        <div className='hang-nut tk-mobile'>
          {user?.role === 'admin' && (
            <Link className='chip' to='/admin'>
              Quản trị
            </Link>
          )}
          <button type='button' className='chip' onClick={() => void logout()}>
            Đăng xuất
          </button>
        </div>
      </div>
    </div>
  )
}
