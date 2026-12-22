// Trang kết quả: 3 lá → khai mở → luận giải, cuộn liền MỘT mạch duy nhất.
// Cuộn lồng nhau khiến người dùng phải đặt ngón đúng ô mới cuộn được — ô hỏi
// tiếp vì thế tách hẳn ra nút nổi (ChatButton).

import { useEffect } from 'react'
import { Markdown } from './Markdown'
import { useStickToBottom } from '../lib/useStickToBottom'
import type { SwipeGesture } from './CardSwipeNav'
import type { Reading } from '../lib/api'

// Coi là "đang ở đáy" nếu cách đáy dưới ngần này pixel. Rộng tay hơn bản cũ
// vì giờ đo trên cả trang chứ không phải một ô nhỏ.
const BOTTOM_THRESHOLD_PX = 90
// Cuộn quá ngần này coi như đã rời khỏi vùng ngắm ba lá.
const SCROLLED_THRESHOLD_PX = 40

export function ReadingPanel({
  reading,
  readingId,
  opening,
  interpretation,
  caveat,
  error,
  isThinking,
  interpretationDone,
  onRestart,
  onScrollStateChange,
  swipeGesture,
}: {
  reading: Reading
  readingId: string | null
  opening: string
  interpretation: string
  caveat: string | null
  error: string | null
  isThinking: boolean
  interpretationDone: boolean
  onRestart: () => void
  /** Báo cho trang biết người dùng đã cuộn xuống phần chữ hay chưa. */
  onScrollStateChange?: (daCuon: boolean) => void
  /** Mobile: vuốt ngang trong khoảng hở đầu trang để đổi lá đang ngắm. */
  swipeGesture?: SwipeGesture
}) {
  // initial=false: mở đầu trang là khoảng hở để ngắm ba lá. Nếu chunk khai mở
  // đầu tiên kéo tuột xuống đáy thì người dùng mất phần ngắm — trên mobile còn
  // làm cụm vuốt/chấm chỉ báo biến mất trước khi kịp chạm vào.
  const { ref: scrollRef, onScroll: stickScroll } = useStickToBottom(
    [opening, interpretation],
    { threshold: BOTTOM_THRESHOLD_PX, initial: false },
  )

  const handleScroll = () => {
    stickScroll()
    const el = scrollRef.current
    if (!el) return
    // Người dùng vừa rời khỏi vùng ngắm ba lá → thu nút mời và vùng vuốt lại,
    // nhường toàn bộ màn hình cho phần chữ.
    onScrollStateChange?.(el.scrollTop > SCROLLED_THRESHOLD_PX)
    // Chữ cuộn chui xuống dưới header: bật dải kính khi tấm chữ chạm tới nó.
    // HeaderBackdrop chỉ theo dõi .trang nên không tự biết vùng cuộn này.
    const bodyTop = el.querySelector('.doc-bai-than')?.getBoundingClientRect().top ?? Infinity
    const headerBottom = document.querySelector('.header-nen')?.getBoundingClientRect().bottom ?? 0
    document.body.classList.toggle('doc-bai-duoi-header', bodyTop < headerBottom)
  }

  useEffect(() => () => document.body.classList.remove('doc-bai-duoi-header'), [])

  return (
    <div className='ui doc-bai' ref={scrollRef} onScroll={handleScroll}>
      {/* Khoảng trống đầu trang để ba lá 3D phía sau còn thấy được. Cuộn lên
          thì phần đọc trườn lên che dần — đó là toàn bộ hiệu ứng "mở ra".

          Đây cũng là bề mặt bắt cử chỉ vuốt ngang đổi lá trên mobile: nó nằm
          TRONG vùng cuộn, nên vuốt dọc vẫn cuộn được như thường. */}
      <div className='doc-bai-dinh' aria-hidden='true' {...swipeGesture} />

      <article className='doc-bai-than'>
        {reading.question && (
          <div className='reading-question'>“{reading.question}”</div>
        )}

        <div className='reading-cards'>
          {reading.cards.map((c) => (
            <div key={c.position} className='rc'>
              <div className='rc-pos'>{c.position}</div>
              <div className='rc-name'>{c.card.name}</div>
              <div className='rc-orient'>
                {c.orientation === 'upright' ? 'Xuôi' : 'Ngược'}
              </div>
              <div className='rc-meaning'>{c.meaning}</div>
            </div>
          ))}
        </div>

        {/* Khai mở — chảy chữ ngay khi lá còn đang đáp xuống */}
        {(opening || (!error && !interpretation)) && (
          <div className='khai-mo'>
            {opening ? (
              <p className='khai-mo-text'>
                {opening}
                {!interpretation && <span className='stream-cursor' />}
              </p>
            ) : (
              <div className='summary-waiting'>
                <span className='orbit' /> Vũ trụ đang lật giở…
              </div>
            )}
          </div>
        )}

        {/* Luận giải đầy đủ */}
        {(interpretation || isThinking) && (
          <div className='reading-summary'>
            <div className='summary-title'>Vũ trụ luận giải</div>
            {isThinking && !interpretation ? (
              <div className='summary-waiting'>
                <span className='orbit' /> Đang chiêm nghiệm ba lá…
              </div>
            ) : (
              <div className='luan-giai'>
                <Markdown text={interpretation} />
                {!interpretationDone && <span className='stream-cursor' />}
              </div>
            )}
          </div>
        )}

        {caveat && <div className='caveat'>{caveat}</div>}
        {error && <div className='bao-loi trong-panel'>{error}</div>}

        {(interpretationDone || error) && (
          <button className='reading-again' onClick={onRestart}>
            ↺ Xem lại lượt mới
          </button>
        )}

        {/* Disclaimer nằm TRONG mạch đọc. Bản nổi cố định ở đáy màn hình bị
            phần đọc che mất, nên chỗ đó ẩn đi (xem .doc-bai ~ .disclaimer). */}
        <p className='panel-disclaimer'>
          Công cụ phản tư &amp; giải trí — không thay thế tư vấn chuyên môn về
          sức khoẻ, tài chính hay pháp lý.
        </p>

        {/* Chừa chỗ cho nút chat nổi khỏi đè lên dòng cuối. */}
        {interpretationDone && readingId && <div className='doc-bai-chan-chat' />}
      </article>
    </div>
  )
}
