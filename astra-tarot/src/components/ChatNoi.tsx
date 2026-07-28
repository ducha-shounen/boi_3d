// Nút chat nổi + khung hội thoại kiểu messenger.
//
// Ô hỏi tiếp trước đây nằm chèn giữa mạch đọc, nên vừa chiếm chỗ của bài luận
// giải vừa tự tạo thêm một vùng cuộn lồng nhau. Nay nó thu về một nút tròn ở
// góc dưới phải; bấm mới bung khung hội thoại.
//
// <ChatBox> luôn được mount, chỉ ẩn/hiện bằng CSS: tháo ra khỏi cây DOM là mất
// sạch hội thoại mỗi lần người dùng đóng khung lại.

import { useEffect, useState } from 'react'
import { ChatBox } from './ChatBox'

export function ChatNoi({ readingId }: { readingId: string }) {
  const [mo, setMo] = useState(false)

  useEffect(() => {
    if (!mo) return
    const phim = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMo(false)
    }
    window.addEventListener('keydown', phim)
    return () => window.removeEventListener('keydown', phim)
  }, [mo])

  return (
    <>
      <button
        className={`chat-nut${mo ? ' chat-nut-mo' : ''}`}
        aria-label={mo ? 'Đóng hỏi thêm' : 'Hỏi thêm về trải bài này'}
        aria-expanded={mo}
        aria-controls='khung-chat'
        onClick={() => setMo((v) => !v)}
      >
        {mo ? (
          <svg viewBox='0 0 24 24' aria-hidden='true'>
            <path
              d='M6 6l12 12M18 6L6 18'
              fill='none'
              stroke='currentColor'
              strokeWidth='1.8'
              strokeLinecap='round'
            />
          </svg>
        ) : (
          <svg viewBox='0 0 24 24' aria-hidden='true'>
            <path
              d='M20 11.5c0 3.9-3.6 7-8 7-1 0-2-.16-2.9-.46L4 19.5l1.2-3.2A6.6 6.6 0 0 1 4 11.5c0-3.9 3.6-7 8-7s8 3.1 8 7Z'
              fill='none'
              stroke='currentColor'
              strokeWidth='1.6'
              strokeLinejoin='round'
            />
          </svg>
        )}
      </button>

      <div
        className={`chat-nen${mo ? ' chat-nen-hien' : ''}`}
        onClick={() => setMo(false)}
        aria-hidden='true'
      />

      <section
        id='khung-chat'
        className={`chat-khung${mo ? ' chat-khung-mo' : ''}`}
      >
        <header className='chat-dau'>
          <span className='chat-dau-ten'>Hỏi thêm về trải bài</span>
          {/* Không đặt tên .chat-dong — class đó đã là "một dòng tin nhắn"
              trong ChatBox. */}
          <button
            className='chat-dau-dong'
            onClick={() => setMo(false)}
            aria-label='Đóng'
          >
            ×
          </button>
        </header>
        <ChatBox readingId={readingId} />
      </section>
    </>
  )
}
