// Hồ sơ cá nhân + "vũ trụ nhớ gì về bạn".
//
// Cặp xưng hô là trường quan trọng nhất ở đây: thiếu nó thì bài đọc gọi sai và
// mất hết sự thân mật của tiếng Việt.

import { useEffect, useState } from 'react'
import {
  layHoSo,
  layKyUc,
  layTuyChonHoSo,
  luuHoSo,
  xoaKyUc,
  type HoSo,
  type KyUc,
  type TuyChonHoSo,
} from '../lib/api'

const NHAN_CHU_DE: Record<string, string> = {
  'tinh-cam': 'Tình cảm',
  'su-nghiep': 'Sự nghiệp',
  'tai-chinh': 'Tài chính',
  'suc-khoe': 'Sức khoẻ',
  'gia-dinh': 'Gia đình',
  'hoc-hanh': 'Học hành',
  'ban-than': 'Bản thân',
}

const HO_SO_RONG: HoSo = {
  display_name: null,
  birth_date: null,
  birth_time: null,
  birth_place: null,
  gender: null,
  pronoun_pair: null,
  relationship_status: null,
  occupation: null,
  focus_areas: [],
  avoid_topics: [],
  tone_pref: 'am-ap',
  depth_pref: 'vua',
  belief_stance: 'tham-khao',
  notes: null,
}

export function ProfilePage() {
  const [hs, setHs] = useState<HoSo>(HO_SO_RONG)
  const [tc, setTc] = useState<TuyChonHoSo | null>(null)
  const [ky, setKy] = useState<KyUc | null>(null)
  const [dangLuu, setDangLuu] = useState(false)
  const [thongBao, setThongBao] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      const [o, h, k] = await Promise.all([
        layTuyChonHoSo(),
        layHoSo(),
        layKyUc(),
      ])
      setTc(o)
      setHs({ ...HO_SO_RONG, ...h })
      setKy(k)
    })()
  }, [])

  const doi = <K extends keyof HoSo>(k: K, v: HoSo[K]) =>
    setHs((s) => ({ ...s, [k]: v }))

  const batChuDe = (cd: string) =>
    setHs((s) => ({
      ...s,
      focus_areas: s.focus_areas.includes(cd)
        ? s.focus_areas.filter((x) => x !== cd)
        : [...s.focus_areas, cd],
    }))

  const luu = async () => {
    setDangLuu(true)
    setThongBao(null)
    try {
      await luuHoSo(hs)
      setThongBao('Đã lưu. Lượt xem bài tiếp theo sẽ dùng hồ sơ mới.')
    } catch (e) {
      setThongBao(e instanceof Error ? e.message : 'Không lưu được.')
    } finally {
      setDangLuu(false)
    }
  }

  const quenHet = async () => {
    if (!confirm('Xoá sạch mọi thứ vũ trụ đang nhớ về bạn? Lịch sử các lượt vẫn còn.'))
      return
    await xoaKyUc()
    setKy(await layKyUc())
  }

  return (
    <div className='trang'>
      <div className='trang-trong'>
        <h1 className='trang-tieu-de'>Hồ sơ của bạn</h1>
        <p className='trang-mo-ta'>
          Những gì bạn điền ở đây được đưa vào mỗi bài đọc, để lời luận giải nói
          đúng với con người bạn. Mọi mục đều tuỳ chọn.
        </p>

        <div className='form-luoi'>
          <label className='o'>
            <span>Tên gọi</span>
            <input
              value={hs.display_name ?? ''}
              onChange={(e) => doi('display_name', e.target.value || null)}
              placeholder='Vũ trụ nên gọi bạn là gì?'
            />
          </label>

          <label className='o'>
            <span>Ngày sinh</span>
            <input
              type='date'
              value={hs.birth_date ?? ''}
              onChange={(e) => doi('birth_date', e.target.value || null)}
            />
          </label>

          <label className='o o-rong'>
            <span>
              Xưng hô <em>— quan trọng nhất</em>
            </span>
            <div className='chip-hang'>
              {(tc?.pronoun_pairs ?? []).map((p) => (
                <button
                  key={p.key}
                  type='button'
                  className={`chip${hs.pronoun_pair === p.key ? ' chip-chon' : ''}`}
                  onClick={() =>
                    doi('pronoun_pair', hs.pronoun_pair === p.key ? null : p.key)
                  }
                >
                  {p.nhan}
                </button>
              ))}
            </div>
          </label>

          <label className='o'>
            <span>Công việc</span>
            <input
              value={hs.occupation ?? ''}
              onChange={(e) => doi('occupation', e.target.value || null)}
            />
          </label>

          <label className='o'>
            <span>Tình trạng mối quan hệ</span>
            <input
              value={hs.relationship_status ?? ''}
              onChange={(e) => doi('relationship_status', e.target.value || null)}
            />
          </label>

          <label className='o o-rong'>
            <span>Bạn quan tâm điều gì</span>
            <div className='chip-hang'>
              {(tc?.focus_areas ?? []).map((cd) => (
                <button
                  key={cd}
                  type='button'
                  className={`chip${hs.focus_areas.includes(cd) ? ' chip-chon' : ''}`}
                  onClick={() => batChuDe(cd)}
                >
                  {NHAN_CHU_DE[cd] ?? cd}
                </button>
              ))}
            </div>
          </label>

          <label className='o'>
            <span>Giọng đọc</span>
            <select
              value={hs.tone_pref}
              onChange={(e) => doi('tone_pref', e.target.value as HoSo['tone_pref'])}
            >
              <option value='am-ap'>Ấm áp, đồng cảm</option>
              <option value='thang-than'>Thẳng thắn, ít vòng vo</option>
              <option value='huyen-bi'>Huyền bí, nhiều hình ảnh</option>
            </select>
          </label>

          <label className='o'>
            <span>Độ dài</span>
            <select
              value={hs.depth_pref}
              onChange={(e) => doi('depth_pref', e.target.value as HoSo['depth_pref'])}
            >
              <option value='ngan'>Ngắn gọn</option>
              <option value='vua'>Vừa phải</option>
              <option value='sau'>Đào sâu</option>
            </select>
          </label>

          <label className='o'>
            <span>Bạn xem tarot như</span>
            <select
              value={hs.belief_stance}
              onChange={(e) =>
                doi('belief_stance', e.target.value as HoSo['belief_stance'])
              }
            >
              <option value='tham-khao'>Một cách phản tư</option>
              <option value='tin'>Mình tin vào tarot</option>
              <option value='hoai-nghi'>Mình khá hoài nghi</option>
            </select>
          </label>

          <label className='o o-rong'>
            <span>Điều bạn muốn người đọc bài biết</span>
            <textarea
              rows={3}
              maxLength={500}
              value={hs.notes ?? ''}
              onChange={(e) => doi('notes', e.target.value || null)}
              placeholder='Hoàn cảnh, điều đang bận tâm…'
            />
          </label>
        </div>

        <div className='hang-nut'>
          <button className='auth-cta nut-vua' onClick={() => void luu()} disabled={dangLuu}>
            {dangLuu ? 'Đang lưu…' : 'Lưu hồ sơ'}
          </button>
          {thongBao && <span className='ghi-chu'>{thongBao}</span>}
        </div>

        <h2 className='trang-tieu-de-phu'>Vũ trụ nhớ gì về bạn</h2>
        {ky && ky.readings_count === 0 ? (
          <p className='trang-mo-ta'>Chưa có gì — hãy xem một lượt bài trước đã.</p>
        ) : (
          ky && (
            <div className='ky-uc'>
              <p className='ky-uc-dong'>
                Bạn đã xem <strong>{ky.readings_count}</strong> lượt.
              </p>
              {ky.rolling_summary && (
                <blockquote className='ky-uc-tom-tat'>{ky.rolling_summary}</blockquote>
              )}
              {Object.keys(ky.recurring_themes).length > 0 && (
                <p className='ky-uc-dong'>
                  Chủ đề hay trở lại:{' '}
                  {Object.entries(ky.recurring_themes)
                    .sort((a, b) => b[1] - a[1])
                    .map(([k, v]) => `${NHAN_CHU_DE[k] ?? k} (${v})`)
                    .join(' · ')}
                </p>
              )}
              {ky.la_hay_ra.length > 0 && (
                <div className='ky-uc-la'>
                  {ky.la_hay_ra.map((l) => (
                    <span key={l.card_id} className='la-chip'>
                      {l.name} <b>×{l.n}</b>
                    </span>
                  ))}
                </div>
              )}
              <button className='nut-nguy-hiem' onClick={() => void quenHet()}>
                Xoá sạch ký ức
              </button>
            </div>
          )
        )}
      </div>
    </div>
  )
}
