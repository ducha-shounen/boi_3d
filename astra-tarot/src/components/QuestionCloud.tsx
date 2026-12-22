import { useEffect, useRef, useState } from 'react'

// Gợi ý câu hỏi để người dùng chạm nhanh.
const SUGGESTIONS = [
  'Tôi nên ở lại hay đổi công việc lúc này?',
  'Tôi có nên mở lòng với người mới không?',
  'Tháng này tôi nên ưu tiên việc gì trước?',
  'Điều gì đang cản tôi tiến lên trong công việc?',
]

// Popup dạng đám mây: người dùng gõ câu hỏi trong lòng rồi bắt đầu xáo bài.
export function QuestionCloud({
  onSubmit,
  onClose,
}: {
  onSubmit: (question: string) => void
  onClose: () => void
}) {
  const [q, setQ] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const canSubmit = q.trim().length > 0
  const submit = () => {
    if (canSubmit) onSubmit(q.trim())
  }

  return (
    <div className='cloud-overlay' onClick={onClose}>
      <div
        className='cloud'
        role='dialog'
        aria-label='Điều câu hỏi'
        onClick={(e) => e.stopPropagation()}
      >
        <div className='cloud-inner'>
          <div className='cloud-title'>Điều một câu hỏi</div>
          <p className='cloud-sub'>
            Tĩnh tâm rồi thả câu hỏi vào vũ trụ. Hỏi càng cụ thể, hướng đi càng rõ.
          </p>

          <textarea
            ref={inputRef}
            className='cloud-input'
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                submit()
              }
            }}
            placeholder='Ví dụ: Tôi có nên nhận lời mời ở công ty mới không?'
            rows={2}
            maxLength={160}
          />

          <div className='cloud-suggest'>
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type='button'
                className='suggest-chip'
                onClick={() => setQ(s)}
              >
                {s}
              </button>
            ))}
          </div>

          <div className='cloud-actions'>
            <button
              className='cloud-cta'
              type='button'
              onClick={submit}
              disabled={!canSubmit}
            >
              Tiếp tục
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
