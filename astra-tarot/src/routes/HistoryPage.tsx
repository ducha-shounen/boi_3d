// Lịch sử các lượt đã xem + xem lại chi tiết một lượt.

import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Markdown } from '../components/Markdown'
import {
  layChiTietLuot,
  layLichSu,
  xoaLuot,
  type ChiTietLuot,
  type LuotTomTat,
} from '../lib/api'

const NGAY = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
})

const fmt = (iso: string) => NGAY.format(new Date(iso))

export function HistoryPage() {
  const [items, setItems] = useState<LuotTomTat[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [dangTai, setDangTai] = useState(true)

  const tai = async (c?: string) => {
    const d = await layLichSu(c)
    setItems((s) => (c ? [...s, ...d.items] : d.items))
    setCursor(d.next_cursor)
    setDangTai(false)
  }

  useEffect(() => {
    void tai()
  }, [])

  const xoa = async (id: string) => {
    if (!confirm('Xoá lượt này? Không khôi phục lại được.')) return
    await xoaLuot(id)
    setItems((s) => s.filter((x) => x.id !== id))
  }

  return (
    <div className='trang'>
      <div className='trang-trong'>
        <h1 className='trang-tieu-de'>Những lượt đã xem</h1>

        {dangTai ? (
          <div className='summary-waiting'>
            <span className='orbit' /> Đang lật giở sổ…
          </div>
        ) : items.length === 0 ? (
          <p className='trang-mo-ta'>
            Chưa có lượt nào. <Link to='/'>Về với bộ bài</Link>.
          </p>
        ) : (
          <ul className='ls-danh-sach'>
            {items.map((r) => (
              <li key={r.id} className='ls-muc'>
                <Link className='ls-lien-ket' to={`/lich-su/${r.id}`}>
                  <div className='ls-ngay'>{fmt(r.created_at)}</div>
                  <div className='ls-cau-hoi'>{r.question}</div>
                  <div className='ls-la'>
                    {r.cards.map((c) => (
                      <span key={c.position} className='la-chip'>
                        {c.name}
                        {c.orientation === 'reversed' && (
                          <em className='la-nguoc'> ngược</em>
                        )}
                      </span>
                    ))}
                  </div>
                </Link>
                <button className='ls-xoa' onClick={() => void xoa(r.id)}>
                  Xoá
                </button>
              </li>
            ))}
          </ul>
        )}

        {cursor && (
          <button className='nut-vua' onClick={() => void tai(cursor)}>
            Xem thêm
          </button>
        )}
      </div>
    </div>
  )
}

export function ReadingDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [r, setR] = useState<ChiTietLuot | null>(null)

  useEffect(() => {
    if (id) void layChiTietLuot(id).then(setR)
  }, [id])


  if (!r) {
    return (
      <div className='trang'>
        <div className='trang-trong'>
          <div className='summary-waiting'>
            <span className='orbit' /> Đang mở lại lượt bài…
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className='trang'>
      <div className='trang-trong'>
        <Link className='ls-quay-lai' to='/lich-su'>
          ← Lịch sử
        </Link>
        <div className='ls-ngay'>{fmt(r.created_at)}</div>
        <h1 className='trang-tieu-de'>“{r.question}”</h1>

        <div className='reading-cards'>
          {r.cards.map((c) => (
            <div key={c.position} className='rc'>
              <div className='rc-pos'>{c.position}</div>
              <div className='rc-name'>{c.name}</div>
              <div className='rc-orient'>
                {c.orientation === 'upright' ? 'Xuôi' : 'Ngược'}
              </div>
            </div>
          ))}
        </div>

        <div className='ct-hoi-thoai'>
          {r.messages.map((m) => (
            <div key={m.id} className={`ct-loi ct-${m.role}`}>
              {m.role === 'user' ? (
                <p className='ct-hoi'>{m.content}</p>
              ) : (
                <div className='luan-giai'>
                  <Markdown text={m.content} />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
