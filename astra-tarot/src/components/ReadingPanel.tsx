// Trang kết quả: 3 lá → khai mở → luận giải, cuộn liền một mạch.
//
// Trước đây đây là một tấm bottom sheet cao cố định, bên TRONG lại có hai ô
// cuộn lồng nhau (bảng luận giải và hội thoại). Người dùng phải đặt ngón đúng
// ô mới cuộn được, còn bài luận giải dài thì chỉ hé ra vài dòng. Nay cả phần
// đọc là MỘT mạch cuộn duy nhất, và ô hỏi tiếp tách hẳn ra nút nổi (ChatNoi).

import { useEffect, useRef } from 'react'
import { Markdown } from './Markdown'
import type { CuChiVuot } from './LuotChonLa'
import type { Reading } from '../lib/api'

// Coi là "đang ở đáy" nếu cách đáy dưới ngần này pixel. Rộng tay hơn bản cũ
// vì giờ đo trên cả trang chứ không phải một ô nhỏ.
const NGUONG_DAY_PX = 90
// Cuộn quá ngần này coi như đã rời khỏi vùng ngắm ba lá.
const NGUONG_DA_CUON_PX = 40

export function ReadingPanel({
  reading,
  readingId,
  khaiMo,
  luanGiai,
  caveat,
  loi,
  dangSuyNghi,
  xongLuanGiai,
  onLamLai,
  onDoiTrangThaiCuon,
  cuChiVuot,
}: {
  reading: Reading
  readingId: string | null
  khaiMo: string
  luanGiai: string
  caveat: string | null
  loi: string | null
  dangSuyNghi: boolean
  xongLuanGiai: boolean
  onLamLai: () => void
  /** Báo cho trang biết người dùng đã cuộn xuống phần chữ hay chưa. */
  onDoiTrangThaiCuon?: (daCuon: boolean) => void
  /** Mobile: vuốt ngang trong khoảng hở đầu trang để đổi lá đang ngắm. */
  cuChiVuot?: CuChiVuot
}) {
  const oCuon = useRef<HTMLDivElement>(null)
  // Bám đáy khi chữ đang chảy — NHƯNG chỉ khi người dùng ĐÃ tự cuộn xuống tới
  // gần đáy. Cuộn ép mỗi lần có chunk mới sẽ giật mất chỗ họ đang đọc.
  //
  // Khởi tạo `false` chứ không phải `true`: mở đầu trang là khoảng hở để ngắm
  // ba lá, nên chunk khai mở đầu tiên mà kéo trang xuống đáy thì người dùng bị
  // cướp mất phần ngắm — trên mobile còn kéo theo việc `daCuonXuong` bật lên và
  // cụm vuốt/chấm chỉ báo biến mất trước khi kịp chạm vào.
  const banoDay = useRef(false)

  useEffect(() => {
    const el = oCuon.current
    if (!el || !banoDay.current) return
    el.scrollTop = el.scrollHeight
  }, [khaiMo, luanGiai])

  const khiCuon = () => {
    const el = oCuon.current
    if (!el) return
    banoDay.current =
      el.scrollHeight - el.scrollTop - el.clientHeight < NGUONG_DAY_PX
    // Người dùng vừa rời khỏi vùng ngắm ba lá → thu nút mời và vùng vuốt lại,
    // nhường toàn bộ màn hình cho phần chữ.
    onDoiTrangThaiCuon?.(el.scrollTop > NGUONG_DA_CUON_PX)
  }

  return (
    <div className='ui doc-bai' ref={oCuon} onScroll={khiCuon}>
      {/* Khoảng trống đầu trang để ba lá 3D phía sau còn thấy được. Cuộn lên
          thì phần đọc trườn lên che dần — đó là toàn bộ hiệu ứng "mở ra".

          Đây cũng là bề mặt bắt cử chỉ vuốt ngang đổi lá trên mobile: nó nằm
          TRONG vùng cuộn, nên vuốt dọc vẫn cuộn được như thường. */}
      <div className='doc-bai-dinh' aria-hidden='true' {...cuChiVuot} />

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
        {(khaiMo || (!loi && !luanGiai)) && (
          <div className='khai-mo'>
            {khaiMo ? (
              <p className='khai-mo-text'>
                {khaiMo}
                {!luanGiai && <span className='stream-cursor' />}
              </p>
            ) : (
              <div className='summary-waiting'>
                <span className='orbit' /> Vũ trụ đang lật giở…
              </div>
            )}
          </div>
        )}

        {/* Luận giải đầy đủ */}
        {(luanGiai || dangSuyNghi) && (
          <div className='reading-summary'>
            <div className='summary-title'>Vũ trụ luận giải</div>
            {dangSuyNghi && !luanGiai ? (
              <div className='summary-waiting'>
                <span className='orbit' /> Đang chiêm nghiệm ba lá…
              </div>
            ) : (
              <div className='luan-giai'>
                <Markdown text={luanGiai} />
                {!xongLuanGiai && <span className='stream-cursor' />}
              </div>
            )}
          </div>
        )}

        {caveat && <div className='caveat'>{caveat}</div>}
        {loi && <div className='bao-loi trong-panel'>{loi}</div>}

        {(xongLuanGiai || loi) && (
          <button className='reading-again' onClick={onLamLai}>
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
        {xongLuanGiai && readingId && <div className='doc-bai-chan-chat' />}
      </article>
    </div>
  )
}
