// Tab "Hồ sơ tarot": những gì được đưa vào mỗi bài đọc, cộng phần "vũ trụ nhớ
// gì về bạn".
//
// Cặp xưng hô là trường quan trọng nhất ở đây: thiếu nó thì bài đọc gọi sai và
// mất hết sự thân mật của tiếng Việt.
//
// State nằm ở AccountPage chứ không ở đây, để chuyển tab qua lại không mất
// những gì đang gõ dở.

import { useState } from 'react'
import {
  clearMemory,
  getMemory,
  saveProfile,
  type Memory,
  type Profile,
  type ProfileOptions,
} from '../lib/api'
import { labelTopic } from '../lib/labels'

export type TarotProfileTabProps = {
  profile: Profile
  options: ProfileOptions | null
  memory: Memory | null
  onProfileChange: (p: Profile) => void
  onMemoryChange: (m: Memory) => void
}

export function TarotProfileTab({
  profile,
  options,
  memory,
  onProfileChange,
  onMemoryChange,
}: TarotProfileTabProps) {
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const update = <K extends keyof Profile>(k: K, v: Profile[K]) =>
    onProfileChange({ ...profile, [k]: v })

  const toggleFocusArea = (topic: string) =>
    onProfileChange({
      ...profile,
      focus_areas: profile.focus_areas.includes(topic)
        ? profile.focus_areas.filter((x) => x !== topic)
        : [...profile.focus_areas, topic],
    })

  const save = async () => {
    setSaving(true)
    setMessage(null)
    try {
      await saveProfile(profile)
      setMessage('Đã lưu. Lượt xem bài tiếp theo sẽ dùng hồ sơ mới.')
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Không lưu được.')
    } finally {
      setSaving(false)
    }
  }

  const forgetAll = async () => {
    if (!confirm('Xoá sạch mọi thứ vũ trụ đang nhớ về bạn? Lịch sử các lượt vẫn còn.'))
      return
    await clearMemory()
    onMemoryChange(await getMemory())
  }

  return (
    <>
      <p className='trang-mo-ta'>
        Những gì bạn điền ở đây được đưa vào mỗi bài đọc, để lời luận giải nói đúng
        với con người bạn. Mọi mục đều tuỳ chọn.
      </p>

      <div className='form-luoi'>
        <label className='o'>
          <span>Ngày sinh</span>
          <input
            type='date'
            value={profile.birth_date ?? ''}
            onChange={(e) => update('birth_date', e.target.value || null)}
          />
        </label>

        <label className='o'>
          <span>Công việc</span>
          <input
            value={profile.occupation ?? ''}
            onChange={(e) => update('occupation', e.target.value || null)}
          />
        </label>

        <label className='o o-rong'>
          <span>
            Xưng hô <em>— quan trọng nhất</em>
          </span>
          <div className='chip-hang'>
            {(options?.pronoun_pairs ?? []).map((p) => (
              <button
                key={p.key}
                type='button'
                className={`chip${profile.pronoun_pair === p.key ? ' chip-chon' : ''}`}
                onClick={() =>
                  update('pronoun_pair', profile.pronoun_pair === p.key ? null : p.key)
                }
              >
                {p.label}
              </button>
            ))}
          </div>
        </label>

        <label className='o o-rong'>
          <span>Tình trạng mối quan hệ</span>
          <input
            value={profile.relationship_status ?? ''}
            onChange={(e) => update('relationship_status', e.target.value || null)}
          />
        </label>

        <label className='o o-rong'>
          <span>Bạn quan tâm điều gì</span>
          <div className='chip-hang'>
            {(options?.focus_areas ?? []).map((topic) => (
              <button
                key={topic}
                type='button'
                className={`chip${profile.focus_areas.includes(topic) ? ' chip-chon' : ''}`}
                onClick={() => toggleFocusArea(topic)}
              >
                {labelTopic(topic)}
              </button>
            ))}
          </div>
        </label>

        <label className='o'>
          <span>Giọng đọc</span>
          <select
            value={profile.tone_pref}
            onChange={(e) => update('tone_pref', e.target.value as Profile['tone_pref'])}
          >
            <option value='warm'>Ấm áp, đồng cảm</option>
            <option value='direct'>Thẳng thắn, ít vòng vo</option>
            <option value='mystical'>Huyền bí, nhiều hình ảnh</option>
          </select>
        </label>

        <label className='o'>
          <span>Độ dài</span>
          <select
            value={profile.depth_pref}
            onChange={(e) => update('depth_pref', e.target.value as Profile['depth_pref'])}
          >
            <option value='short'>Ngắn gọn</option>
            <option value='medium'>Vừa phải</option>
            <option value='deep'>Đào sâu</option>
          </select>
        </label>

        <label className='o'>
          <span>Bạn xem tarot như</span>
          <select
            value={profile.belief_stance}
            onChange={(e) =>
              update('belief_stance', e.target.value as Profile['belief_stance'])
            }
          >
            <option value='reflective'>Một cách phản tư</option>
            <option value='believer'>Mình tin vào tarot</option>
            <option value='skeptic'>Mình khá hoài nghi</option>
          </select>
        </label>

        <label className='o o-rong'>
          <span>Điều bạn muốn người đọc bài biết</span>
          <textarea
            rows={3}
            maxLength={500}
            value={profile.notes ?? ''}
            onChange={(e) => update('notes', e.target.value || null)}
            placeholder='Hoàn cảnh, điều đang bận tâm…'
          />
        </label>
      </div>

      <div className='hang-nut'>
        <button className='auth-cta nut-vua' onClick={() => void save()} disabled={saving}>
          {saving ? 'Đang lưu…' : 'Lưu hồ sơ'}
        </button>
        {message && <span className='ghi-chu'>{message}</span>}
      </div>

      <h2 className='trang-tieu-de-phu'>Vũ trụ nhớ gì về bạn</h2>
      {memory && memory.readings_count === 0 ? (
        <p className='trang-mo-ta'>Chưa có gì — hãy xem một lượt bài trước đã.</p>
      ) : (
        memory && (
          <div className='ky-uc'>
            <p className='ky-uc-dong'>
              Bạn đã xem <strong>{memory.readings_count}</strong> lượt.
            </p>
            {memory.rolling_summary && (
              <blockquote className='ky-uc-tom-tat'>{memory.rolling_summary}</blockquote>
            )}
            {Object.keys(memory.recurring_themes).length > 0 && (
              <p className='ky-uc-dong'>
                Chủ đề hay trở lại:{' '}
                {Object.entries(memory.recurring_themes)
                  .sort((a, b) => b[1] - a[1])
                  .map(([k, v]) => `${labelTopic(k)} (${v})`)
                  .join(' · ')}
              </p>
            )}
            {memory.top_cards.length > 0 && (
              <div className='ky-uc-la'>
                {memory.top_cards.map((l) => (
                  <span key={l.card_id} className='la-chip'>
                    {l.name} <b>×{l.count}</b>
                  </span>
                ))}
              </div>
            )}
            <button className='nut-nguy-hiem' onClick={() => void forgetAll()}>
              Xoá sạch ký ức
            </button>
          </div>
        )
      )}
    </>
  )
}
