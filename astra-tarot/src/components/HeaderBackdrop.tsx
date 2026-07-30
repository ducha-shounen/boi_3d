// Dải nền kính mờ sau header, chỉ hiện khi đã cuộn.
//
// Bắt scroll ở capture phase trên document: sự kiện `scroll` KHÔNG nổi bọt,
// nhưng vẫn đi qua capture — nhờ vậy một listener duy nhất bắt được mọi vùng
// cuộn mà không cần từng trang tự gắn.

import { useEffect, useState } from 'react'

const SCROLL_THRESHOLD_PX = 8

export function HeaderBackdrop() {
  const [isScrolled, setIsScrolled] = useState(false)

  useEffect(() => {
    const handleScroll = (e: Event) => {
      const t = e.target
      // Chỉ tính vùng cuộn của TRANG, không tính bảng luận giải hay ô chat —
      // cuộn trong đó không nên làm header đổi trạng thái.
      const el =
        t instanceof HTMLElement && t.classList.contains('trang')
          ? t
          : t === document
            ? document.documentElement
            : null
      if (!el) return
      setIsScrolled(el.scrollTop > SCROLL_THRESHOLD_PX)
    }

    document.addEventListener('scroll', handleScroll, { capture: true, passive: true })
    return () => document.removeEventListener('scroll', handleScroll, { capture: true })
  }, [])

  // Đổi route thì vùng cuộn cũ bị gỡ, phải trả header về trạng thái đầu.
  useEffect(() => {
    setIsScrolled(false)
  }, [])

  return <div className={`header-nen${isScrolled ? ' header-nen-hien' : ''}`} />
}
