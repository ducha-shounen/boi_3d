// Dải nền kính mờ phía sau tiêu đề + thanh điều hướng, chỉ hiện khi đã cuộn.
//
// Ở đỉnh trang thì trong suốt hoàn toàn để không che mất bầu trời 3D; cuộn
// xuống thì mờ dần thành lớp kính có viền, giúp chữ luôn đọc được trên nền
// nội dung.
//
// Bắt scroll bằng capture phase trên document: sự kiện `scroll` KHÔNG nổi bọt,
// nhưng vẫn đi qua giai đoạn capture — nhờ vậy một listener duy nhất bắt được
// mọi vùng cuộn (.trang, .reading-summary…) mà không cần mỗi trang tự gắn.

import { useEffect, useState } from 'react'

const NGUONG_PX = 8

export function HeaderNen() {
  const [daCuon, setDaCuon] = useState(false)

  useEffect(() => {
    const kiem = (e: Event) => {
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
      setDaCuon(el.scrollTop > NGUONG_PX)
    }

    document.addEventListener('scroll', kiem, { capture: true, passive: true })
    return () => document.removeEventListener('scroll', kiem, { capture: true })
  }, [])

  // Đổi route thì vùng cuộn cũ bị gỡ, phải trả header về trạng thái đầu.
  useEffect(() => {
    setDaCuon(false)
  }, [])

  return <div className={`header-nen${daCuon ? ' header-nen-hien' : ''}`} />
}
