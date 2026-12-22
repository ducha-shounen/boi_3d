// Lịch sử các lượt đã xem + xem lại chi tiết một lượt.

import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ChatButton } from '../components/ChatButton'
import { Markdown } from '../components/Markdown'
import { useAuth } from '../lib/auth'
import { clearCurrentReading, loadCurrentReading } from '../lib/currentReading'
import { formatDateTime } from '../lib/format'
import {
  getReadingDetail,
  getHistory,
  deleteReading,
  streamInterpretation,
  streamOpening,
  type ReadingDetail,
  type ReadingSummary,
} from '../lib/api'

export function HistoryPage() {
  const { user } = useAuth()
  const [items, setItems] = useState<ReadingSummary[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [isLoading, setLoading] = useState(true)

  const load = async (c?: string) => {
    const d = await getHistory(c)
    setItems((s) => (c ? [...s, ...d.items] : d.items))
    setCursor(d.next_cursor)
    setLoading(false)
  }

  useEffect(() => {
    void load()
  }, [])

  const handleDelete = async (id: string) => {
    if (!confirm('Xoá lượt này? Không khôi phục lại được.')) return
    await deleteReading(id)
    if (user && loadCurrentReading(user.id)?.readingId === id) clearCurrentReading(user.id)
    setItems((s) => s.filter((x) => x.id !== id))
  }

  return (
    <div className='trang'>
      <div className='trang-trong'>
        <h1 className='trang-tieu-de'>Những lượt đã xem</h1>

        {isLoading ? (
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
                <Link className='ls-lien-ket' to={`/history/${r.id}`}>
                  <div className='ls-ngay'>{formatDateTime(r.created_at)}</div>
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
                <button className='ls-xoa' onClick={() => void handleDelete(r.id)}>
                  Xoá
                </button>
              </li>
            ))}
          </ul>
        )}

        {cursor && (
          <button className='nut-vua' onClick={() => void load(cursor)}>
            Xem thêm
          </button>
        )}
      </div>
    </div>
  )
}

export function ReadingDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [r, setDetail] = useState<ReadingDetail | null>(null)

  // Chữ của pha đang được viết tiếp; null = không có gì dở dang.
  const [live, setLive] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    const abort = new AbortController()

    // Lượt bị bỏ dở trước khi có luận giải thì viết nốt ngay khi mở lại.
    const open = async () => {
      let detail = await getReadingDetail(id)
      for (const [phase, stream] of [
        ['opening', streamOpening],
        ['interpretation', streamInterpretation],
      ] as const) {
        if (abort.signal.aborted) return
        setDetail(detail)
        if (detail.messages.some((m) => m.phase === phase)) continue

        let failed = false
        setLive('')
        await stream(
          id,
          {
            onChunk: (d) => setLive((s) => (s ?? '') + d),
            onError: (m) => {
              failed = true
              setError(m)
            },
          },
          abort.signal,
        )
        if (failed || abort.signal.aborted) return
        detail = await getReadingDetail(id)
      }
      if (abort.signal.aborted) return
      setDetail(detail)
      setLive(null)
    }

    open().catch((err) => {
      if (!abort.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Không mở được lượt này.')
      }
    })
    return () => abort.abort()
  }, [id])

  if (!r) {
    return (
      <div className='trang'>
        <div className='trang-trong'>
          {error ? (
            <div className='bao-loi trong-panel'>{error}</div>
          ) : (
            <div className='summary-waiting'>
              <span className='orbit' /> Đang mở lại lượt bài…
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className='trang'>
      <div className='trang-trong'>
        <Link className='ls-quay-lai' to='/history'>
          ← Lịch sử
        </Link>
        <div className='ls-ngay'>{formatDateTime(r.created_at)}</div>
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
          {live !== null &&
            (live ? (
              <div className='luan-giai'>
                <Markdown text={live} />
              </div>
            ) : (
              !error && (
                <div className='summary-waiting'>
                  <span className='orbit' /> Đang viết nốt bài luận giải…
                </div>
              )
            ))}
          {error && <div className='bao-loi trong-panel'>{error}</div>}
        </div>

        {live === null && r.messages.some((m) => m.phase === 'interpretation') && (
          <>
            <div className='doc-bai-chan-chat' />
            <ChatButton readingId={r.id} />
          </>
        )}
      </div>
    </div>
  )
}
