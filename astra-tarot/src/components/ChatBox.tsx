// Hỏi tiếp sau khi đã có bài luận giải — vẫn nằm trong CÙNG conversation.
// Bốc lượt mới mới reset.
//
// Chỉ là RUỘT của khung hội thoại; phần nút nổi và đóng/mở nằm ở ChatNoi.

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Markdown } from './Markdown'
import { streamHoiTiep } from '../lib/api'

const NGUONG_DAY_PX = 50

type LuotLoi = { vai: 'toi' | 'bai'; noiDung: string }

export function ChatBox({ readingId }: { readingId: string }) {
  const [lich_su, setLichSu] = useState<LuotLoi[]>([])
  const [nhap, setNhap] = useState('')
  const [dangTraLoi, setDangTraLoi] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const oCuon = useRef<HTMLDivElement>(null)
  // Chỉ bám đáy khi người dùng chưa tự cuộn lên xem lại.
  const banoDay = useRef(true)

  useEffect(() => {
    const el = oCuon.current
    if (!el || !banoDay.current) return
    el.scrollTop = el.scrollHeight
  }, [lich_su])

  const khiCuon = () => {
    const el = oCuon.current
    if (!el) return
    banoDay.current =
      el.scrollHeight - el.scrollTop - el.clientHeight < NGUONG_DAY_PX
  }

  const gui = async (e: FormEvent) => {
    e.preventDefault()
    const cau = nhap.trim()
    if (!cau || dangTraLoi) return

    setNhap('')
    setLichSu((s) => [...s, { vai: 'toi', noiDung: cau }, { vai: 'bai', noiDung: '' }])
    setDangTraLoi(true)
    abort.current = new AbortController()

    const themVao = (d: string) =>
      setLichSu((s) => {
        const ra = [...s]
        ra[ra.length - 1] = {
          vai: 'bai',
          noiDung: ra[ra.length - 1].noiDung + d,
        }
        return ra
      })

    try {
      await streamHoiTiep(
        readingId,
        cau,
        {
          onChunk: themVao,
          onError: (m) => themVao(`\n\n_${m}_`),
        },
        abort.current.signal,
      )
    } finally {
      setDangTraLoi(false)
    }
  }

  return (
    <div className='chat'>
      <div className='chat-lich-su' ref={oCuon} onScroll={khiCuon}>
        {lich_su.length === 0 ? (
          <p className='chat-moi'>
            Ba lá đã nói phần của chúng. Còn gì bạn muốn hỏi thêm?
          </p>
        ) : (
          lich_su.map((l, i) => (
            <div key={i} className={`chat-dong chat-${l.vai}`}>
              {l.vai === 'toi' ? (
                <p>{l.noiDung}</p>
              ) : l.noiDung ? (
                <Markdown text={l.noiDung} />
              ) : (
                <span className='summary-waiting'>
                  <span className='orbit' /> đang lắng nghe…
                </span>
              )}
            </div>
          ))
        )}
      </div>

      <form className='chat-form' onSubmit={gui}>
        <input
          className='chat-input'
          value={nhap}
          onChange={(e) => setNhap(e.target.value)}
          placeholder='Hỏi thêm về trải bài này…'
          maxLength={1000}
          disabled={dangTraLoi}
        />
        <button
          className='chat-gui'
          type='submit'
          disabled={dangTraLoi || !nhap.trim()}
        >
          Hỏi
        </button>
      </form>
    </div>
  )
}
