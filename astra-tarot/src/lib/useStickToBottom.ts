import { useEffect, useRef } from 'react'

// Bám đáy khi nội dung đang chảy, NHƯNG chỉ khi người dùng đang ở gần đáy.
// Cuộn ép mỗi lần có chunk mới sẽ giật mất chỗ họ đang đọc.
export function useStickToBottom(
  deps: unknown[],
  { threshold, initial }: { threshold: number; initial: boolean },
) {
  const ref = useRef<HTMLDivElement>(null)
  const stick = useRef(initial)

  useEffect(() => {
    const el = ref.current
    if (!el || !stick.current) return
    el.scrollTop = el.scrollHeight
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  const onScroll = () => {
    const el = ref.current
    if (!el) return
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < threshold
  }

  return { ref, onScroll }
}
