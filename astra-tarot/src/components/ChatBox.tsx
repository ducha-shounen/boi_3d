// Hỏi tiếp sau khi đã có bài luận giải — vẫn nằm trong CÙNG conversation.
// Bốc lượt mới mới reset.
//
// Chỉ là RUỘT của khung hội thoại; phần nút nổi và đóng/mở nằm ở ChatButton.

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Markdown } from './Markdown'
import { useStickToBottom } from '../lib/useStickToBottom'
import { getReadingDetail, streamFollowUp } from '../lib/api'

const BOTTOM_THRESHOLD_PX = 50

type ChatTurn = { role: 'toi' | 'bai'; content: string }

export function ChatBox({ readingId }: { readingId: string }) {
  const [history, setHistory] = useState<ChatTurn[]>([])
  const [input, setInput] = useState('')
  const [isReplying, setIsReplying] = useState(false)
  const abort = useRef<AbortController | null>(null)
  // Bám đáy ngay từ đầu: khung chat mở ra là để đọc lượt mới nhất.
  const { ref: scrollRef, onScroll: handleScroll } = useStickToBottom([history], {
    threshold: BOTTOM_THRESHOLD_PX,
    initial: true,
  })

  // Nạp những câu đã hỏi ở lần xem trước. Ghép vào ĐẦU: người dùng có thể đã
  // kịp gửi câu mới trong lúc chờ.
  useEffect(() => {
    let isStale = false
    getReadingDetail(readingId)
      .then((detail) => {
        if (isStale) return
        const past = detail.messages
          .filter((m) => m.phase === 'chat')
          .map((m): ChatTurn => ({ role: m.role === 'user' ? 'toi' : 'bai', content: m.content }))
        setHistory((s) => [...past, ...s])
      })
      .catch(() => {})
    return () => {
      isStale = true
    }
  }, [readingId])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const trimmedQuestion = input.trim()
    if (!trimmedQuestion || isReplying) return

    setInput('')
    setHistory((s) => [...s, { role: 'toi', content: trimmedQuestion }, { role: 'bai', content: '' }])
    setIsReplying(true)
    abort.current = new AbortController()

    const appendChunk = (d: string) =>
      setHistory((s) => {
        const next = [...s]
        next[next.length - 1] = {
          role: 'bai',
          content: next[next.length - 1].content + d,
        }
        return next
      })

    try {
      await streamFollowUp(
        readingId,
        trimmedQuestion,
        {
          onChunk: appendChunk,
          onError: (m) => appendChunk(`\n\n_${m}_`),
        },
        abort.current.signal,
      )
    } finally {
      setIsReplying(false)
    }
  }

  return (
    <div className='chat'>
      <div className='chat-lich-su' ref={scrollRef} onScroll={handleScroll}>
        {history.length === 0 ? (
          <p className='chat-moi'>
            Ba lá đã nói phần của chúng. Còn gì bạn muốn hỏi thêm?
          </p>
        ) : (
          history.map((l, i) => (
            <div key={i} className={`chat-dong chat-${l.role}`}>
              {l.role === 'toi' ? (
                <p>{l.content}</p>
              ) : l.content ? (
                <Markdown text={l.content} />
              ) : (
                <span className='summary-waiting'>
                  <span className='orbit' /> đang lắng nghe…
                </span>
              )}
            </div>
          ))
        )}
      </div>

      <form className='chat-form' onSubmit={handleSubmit}>
        <input
          className='chat-input'
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder='Hỏi thêm về trải bài này…'
          maxLength={1000}
          enterKeyHint='send'
          disabled={isReplying}
        />
        <button
          className='chat-gui'
          type='submit'
          disabled={isReplying || !input.trim()}
        >
          Hỏi
        </button>
      </form>
    </div>
  )
}
