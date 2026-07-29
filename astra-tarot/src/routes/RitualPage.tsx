// Trang nghi thức — toàn bộ vòng đời một lượt xem bài.
//
// TIMELINE (giữ nguyên vũ đạo xáo bài 8.5s đã có):
//   t=0      gửi câu hỏi → pha 'shuffling', bắt đầu thu entropy
//   t=2600   lấy entropy → POST /tarot/draw → có 3 lá → MỞ NGAY luồng khai mở
//   t=8500   ShuffleDeck báo vũ đạo chạy trọn → trao bài (chỉ khi đã có lá)
//   t≈9700   3 lá đáp xuống → pha 'result'
//   sau đó   khai mở xong + lá đã đáp → sau 800ms TỰ mở luồng luận giải
//   xong     hiện ô hỏi tiếp
//
// Nếu /draw chậm hơn 8.5s: KHÔNG trao bài, mà tăng runId để ShuffleDeck chạy
// một vũ đạo mới — bộ bài tiếp tục múa thay vì đứng hình. Lá về giữa vòng đó
// thì ĐỢI HẾT VÒNG rồi mới trao, chứ không cắt ngang động tác.
//
// MỐC TRAO BÀI LÀ `onShuffleComplete` CỦA ShuffleDeck, không phải setTimeout.
// Bản trước hẹn giờ riêng bằng setTimeout(SHUFFLE_MS): hết giờ mà chưa có lá
// thì nó chỉ tăng runId rồi thôi — không hẹn giờ lại, cũng không nhả cờ mà
// đường dự phòng đang chờ. Lá về muộn là kẹt vĩnh viễn ở pha 'shuffling':
// luồng khai mở vẫn chảy đủ chữ, nhưng ReadingPanel không hiện và luận giải
// không bao giờ khởi động. Nay ShuffleDeck báo sau MỖI vòng nên tự lặp được.

import { useCallback, useEffect, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls, Environment } from '@react-three/drei'
import { EffectComposer, Bloom } from '@react-three/postprocessing'
import { CameraTuChinh } from '../components/CameraTuChinh'
import { Ritual, type RitualPhase } from '../components/Ritual'
import { QuestionCloud } from '../components/QuestionCloud'
import { ReadingPanel } from '../components/ReadingPanel'
import { ChatNoi } from '../components/ChatNoi'
import { ChiBaoLa, useVuotNgang } from '../components/LuotChonLa'
import { NutMoGiaiNghia } from '../components/NutMoGiaiNghia'
import { batDauThu, dungThu, layEntropy } from '../lib/entropy'
import {
  bocBai,
  layHanMuc,
  moTaThoiGianReset,
  sangDraws,
  streamKhaiMo,
  streamLuanGiai,
  xemTruoc,
  ENTROPY_WINDOW_MS,
  SHUFFLE_MS,
  type Draw,
  type HanMuc,
  type Reading,
} from '../lib/api'

const TRE_TRUOC_LUAN_GIAI_MS = 800

// Hạn chót cho POST /tarot/draw, tính từ lúc chốt entropy. Đặt bằng đúng hai
// vòng vũ đạo: quá đó thì backend không phải là "chậm" nữa mà là hỏng, và để
// bộ bài múa tiếp chỉ tổ giấu lỗi khỏi mắt người dùng. Rộng tay chừng này là
// để cold start của Neon/Render còn kịp thở.
const HAN_BOC_MS = SHUFFLE_MS * 2

// Ngưỡng bắt đầu nhắc "sắp hết lượt".
const NGUONG_NHAC = 3

function thongDiepHetLuot(hm: HanMuc): string {
  if (hm.gioi_han === 0) {
    return 'Tài khoản của bạn chưa được mở quyền bốc bài. Hãy liên hệ người quản lý hệ thống nhé.'
  }
  return `Hôm nay bạn đã xem hết ${hm.gioi_han} lượt. Hạn mức làm mới sau ${moTaThoiGianReset(hm.giay_toi_khi_reset)}.`
}

/** Màn cảm ứng hẹp — quyết định một lần lúc mount là đủ. */
function dungLaMobile(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(max-width: 820px), (pointer: coarse)').matches
}

export function RitualPage() {
  const [laMobile] = useState(dungLaMobile)
  const [phase, setPhase] = useState<RitualPhase>('home')
  const [askOpen, setAskOpen] = useState(false)
  const [runId, setRunId] = useState(0)
  const [question, setQuestion] = useState('')
  const [draws, setDraws] = useState<Draw[] | null>(null)
  const [readingId, setReadingId] = useState<string | null>(null)

  const [khaiMo, setKhaiMo] = useState('')
  const [luanGiai, setLuanGiai] = useState('')
  const [caveat, setCaveat] = useState<string | null>(null)
  const [loi, setLoi] = useState<string | null>(null)
  const [dangSuyNghi, setDangSuyNghi] = useState(false)
  const [xongKhaiMo, setXongKhaiMo] = useState(false)
  const [xongLuanGiai, setXongLuanGiai] = useState(false)
  const [hanMuc, setHanMuc] = useState<HanMuc | null>(null)
  // Số vòng vũ đạo đã múa THÊM vì lá chưa về. >0 nghĩa là đang chờ lâu bất
  // thường — dùng để đổi lời trên pill thay vì cứ "khẽ di tay" mãi.
  const [vongCho, setVongCho] = useState(0)

  // Nạp hạn mức khi vào trang và sau mỗi lượt, để người dùng biết trước còn
  // bao nhiêu lượt thay vì bị chặn đột ngột.
  const napHanMuc = useCallback(() => {
    void layHanMuc()
      .then(setHanMuc)
      .catch(() => {})
  }, [])
  useEffect(napHanMuc, [napHanMuc])

  const landed = useRef(0)
  const daTrao = useRef(false)
  // `onShuffleComplete` chạy trong useFrame nên phải đọc lá qua ref — state
  // đóng băng trong callback sẽ luôn là null của lượt vừa bắt đầu.
  const drawsRef = useRef<Draw[] | null>(null)
  const traoTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const drawTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const abort = useRef<AbortController | null>(null)
  // Controller RIÊNG cho /draw. Không dùng chung `abort` với các luồng SSE:
  // hạn chót của việc bốc lá mà bắn nhầm vào luồng khai mở đang chảy thì chữ
  // đứt ngang giữa câu.
  const bocAbort = useRef<AbortController | null>(null)
  // Khoá theo "readingId:phase" để <StrictMode> mount hai lần không mở hai
  // luồng. Backend cũng idempotent, nhưng cần CẢ HAI lớp mới chắc.
  const daMoLuong = useRef<Set<string>>(new Set())
  const daDapDu = useRef(false)

  const donDep = useCallback(() => {
    if (traoTimer.current) clearTimeout(traoTimer.current)
    traoTimer.current = null
    if (drawTimer.current) clearTimeout(drawTimer.current)
    drawTimer.current = null
    abort.current?.abort()
    bocAbort.current?.abort()
    bocAbort.current = null
    dungThu()
  }, [])

  useEffect(() => donDep, [donDep])

  const traoBai = useCallback(() => {
    if (daTrao.current) return
    daTrao.current = true
    if (traoTimer.current) clearTimeout(traoTimer.current)
    traoTimer.current = null
    setPhase('dealing')
  }, [])

  /** Đặt lá vào cả state (để vẽ) lẫn ref (để callback trong useFrame đọc). */
  const datDraws = useCallback((d: Draw[] | null) => {
    drawsRef.current = d
    setDraws(d)
  }, [])

  // ShuffleDeck vừa chạy TRỌN một vòng vũ đạo. Đây là mốc trao bài duy nhất:
  // có lá thì trao, chưa có thì tăng runId cho bộ bài múa thêm một vòng nữa và
  // hỏi lại ở cuối vòng đó. Lá về giữa chừng vì thế luôn được đợi hết động tác
  // đang dở rồi mới trao.
  const khiXaoXong = useCallback(() => {
    if (daTrao.current) return
    if (drawsRef.current) return traoBai()
    setRunId((r) => r + 1)
    setVongCho((v) => v + 1)
  }, [traoBai])

  /**
   * Lưới an toàn, bật khi đã có lá trong tay.
   *
   * `khiXaoXong` chạy trong useFrame, tức phụ thuộc vào việc Canvas còn vẽ.
   * Mất WebGL context hay tab bị ẩn quá lâu là nó im luôn, và người dùng lại
   * kẹt đúng kiểu cũ. Quá hai vòng vũ đạo mà vẫn chưa trao thì trao thẳng —
   * cắt ngang động tác còn hơn đứng hình.
   */
  const moLuoiAnToan = useCallback(() => {
    if (traoTimer.current || daTrao.current) return
    traoTimer.current = setTimeout(() => {
      traoTimer.current = null
      traoBai()
    }, SHUFFLE_MS * 2)
  }, [traoBai])

  // Mở luồng khai mở ngay khi có lá — chữ chảy trong lúc hiệu ứng xáo còn chạy.
  const moKhaiMo = useCallback((rid: string) => {
    const khoa = `${rid}:khai_mo`
    if (daMoLuong.current.has(khoa)) return
    daMoLuong.current.add(khoa)

    void streamKhaiMo(
      rid,
      {
        onChunk: (d) => setKhaiMo((s) => s + d),
        onError: (m) => {
          setLoi(m)
          setXongKhaiMo(true)
        },
        onDone: () => setXongKhaiMo(true),
      },
      abort.current?.signal,
    )
  }, [])

  const moLuanGiai = useCallback((rid: string) => {
    const khoa = `${rid}:luan_giai`
    if (daMoLuong.current.has(khoa)) return
    daMoLuong.current.add(khoa)

    setDangSuyNghi(true)
    void streamLuanGiai(
      rid,
      {
        onThinking: () => setDangSuyNghi(true),
        onChunk: (d) => {
          setDangSuyNghi(false)
          setLuanGiai((s) => s + d)
        },
        onCaveat: (t) => setCaveat(t),
        onError: (m) => {
          setLoi(m)
          setDangSuyNghi(false)
          setXongLuanGiai(true)
        },
        onDone: () => {
          setDangSuyNghi(false)
          setXongLuanGiai(true)
        },
      },
      abort.current?.signal,
    )
  }, [])

  // Bắt đầu một lượt.
  const batDau = useCallback(
    (q: string) => {
      donDep()
      abort.current = new AbortController()
      daMoLuong.current.clear()

      setQuestion(q)
      datDraws(null)
      setReadingId(null)
      setKhaiMo('')
      setLuanGiai('')
      setCaveat(null)
      setLoi(null)
      setXongKhaiMo(false)
      setXongLuanGiai(false)
      setAskOpen(false)
      setVongCho(0)
      landed.current = 0
      daTrao.current = false
      daDapDu.current = false
      setRunId((r) => r + 1)
      setPhase('shuffling')

      // Mốc trao bài do ShuffleDeck báo qua `khiXaoXong` — ở đây không hẹn giờ
      // riêng nữa, vì hai đồng hồ song song chính là gốc của lỗi kẹt cũ.

      // Đợi người dùng khẽ di tay một lúc rồi mới chốt entropy.
      drawTimer.current = setTimeout(async () => {
        drawTimer.current = null

        // Hạn chót. `quaHan` để phân biệt hai kiểu huỷ dùng chung một
        // AbortError: hết giờ (phải báo cho người dùng) và người dùng tự bỏ
        // lượt / rời trang (im lặng, vì họ biết mình vừa làm gì rồi).
        const boc = new AbortController()
        bocAbort.current = boc
        let quaHan = false
        const hanTimer = setTimeout(() => {
          quaHan = true
          boc.abort()
        }, HAN_BOC_MS)

        try {
          const kq = await bocBai(q, layEntropy(), boc.signal)
          dungThu()
          datDraws(sangDraws(kq.cards))
          setReadingId(kq.reading_id)
          moKhaiMo(kq.reading_id)
          napHanMuc()
          moLuoiAnToan()
        } catch (err) {
          // Đọc thẳng `.name`: fetch ném ra DOMException chứ không phải Error,
          // và quan hệ instanceof giữa hai lớp đó không đáng để đặt cược.
          const laHuy = (err as { name?: string } | null)?.name === 'AbortError'
          // Bỏ lượt giữa chừng thì lượt này coi như chưa từng có: đừng đụng
          // vào state, vì lượt MỚI có thể đã bắt đầu chạy rồi.
          if (laHuy && !quaHan) return

          napHanMuc() // có thể vừa bị chặn vì hết hạn mức
          dungThu()
          // KHÔNG rơi về bốc bài phía client — sẽ phá mạch seed/kiểm chứng.
          setLoi(
            quaHan
              ? 'Vũ trụ chưa kịp trả lời. Thử bốc lại một lượt nhé.'
              : err instanceof Error
                ? err.message
                : 'Không bốc được bài, thử lại nhé.',
          )
          setPhase('home')
        } finally {
          clearTimeout(hanTimer)
          if (bocAbort.current === boc) bocAbort.current = null
        }
      }, ENTROPY_WINDOW_MS)
    },
    [donDep, moKhaiMo, datDraws, moLuoiAnToan, napHanMuc],
  )

  const khiDap = useCallback(() => {
    landed.current += 1
    if (landed.current >= 3) {
      daDapDu.current = true
      setPhase('result')
    }
  }, [])

  // Khai mở xong + lá đã đáp → tự chạy tiếp luận giải.
  useEffect(() => {
    if (!readingId || !xongKhaiMo || phase !== 'result' || loi) return
    const t = setTimeout(() => moLuanGiai(readingId), TRE_TRUOC_LUAN_GIAI_MS)
    return () => clearTimeout(t)
  }, [readingId, xongKhaiMo, phase, loi, moLuanGiai])

  // --- Mobile: xem từng lá một, phần chữ nằm sẵn bên dưới mạch cuộn ---------
  // Trên màn dọc, bày ba lá cùng lúc thì mỗi lá chỉ còn bằng con tem — không
  // thấy được hoa văn, mà đó lại là thứ đẹp nhất của bộ bài.
  const [tieuDiem, setTieuDiem] = useState(1) // bắt đầu ở lá Hiện tại
  const [daCuonXuong, setDaCuonXuong] = useState(false)

  // Mỗi lượt mới thì đưa lại về lá giữa và thu phần chữ lại.
  useEffect(() => {
    setTieuDiem(1)
    setDaCuonXuong(false)
  }, [runId])

  const moGiaiNghia = useCallback(() => {
    document
      .querySelector('.doc-bai-than')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const lamLai = useCallback(() => {
    donDep()
    daTrao.current = false
    setPhase('home')
    datDraws(null)
    setReadingId(null)
    setQuestion('')
    setKhaiMo('')
    setLuanGiai('')
    setCaveat(null)
    setLoi(null)
    setXongKhaiMo(false)
    setXongLuanGiai(false)
    setVongCho(0)
    daMoLuong.current.clear()
  }, [donDep, datDraws])

  const xemTruocReading: Reading | null = draws
    ? xemTruoc(question, draws)
    : null

  // Ba lá đã (hoặc đang) rời bộ bài ra chỗ của mình.
  const dangTraiBai = phase === 'dealing' || phase === 'result'

  // Cử chỉ vuốt ngang đổi lá. Hook phải gọi vô điều kiện, nên điều kiện bật
  // nằm trong `bat` chứ không phải ở chỗ gọi.
  const cuChiVuot = useVuotNgang({
    soLa: draws?.length ?? 0,
    tieuDiem,
    onDoi: setTieuDiem,
    bat: laMobile && phase === 'result' && draws !== null,
  })

  return (
    <>
      <Canvas
        camera={{ position: [0, 0, 8.4], fov: 35 }}
        gl={{ antialias: true }}
        // Chặn devicePixelRatio ở 2: điện thoại đời mới có dpr 3-4, render ở
        // mức đó chỉ tốn pin và làm tụt khung hình mà mắt không thấy khác.
        dpr={[1, 2]}
      >
        <color attach='background' args={['#05060f']} />
        <hemisphereLight args={['#9aa6d6', '#0d0b18', 0.45]} />
        <directionalLight
          position={[-4, 5, 6]}
          intensity={1.5}
          color='#fff2dd'
        />
        <directionalLight
          position={[3, -2, -5]}
          intensity={1.1}
          color='#6f7bb0'
        />
        <Environment preset='night' />
        {/* Bám PHA chứ không bám `draws !== null`.
            `draws` về từ giây thứ ~2.6, tức GIỮA lúc bộ bài còn đang xáo. Bản
            trước đổi khung hình ngay tại đó: trên iPhone dọc camera nhảy từ
            z=15 xuống z≈8.6 trong một khung hình — vừa làm bộ bài "tự dưng
            phóng to", vừa cắt cụt vũ đạo xáo vì khung hình một-lá chỉ rộng 2.5
            đơn vị mà các thao tác xáo văng ra tới ±3. */}
        <CameraTuChinh
          dangTraiBai={dangTraiBai}
          motLaMotLuc={laMobile && dangTraiBai}
        />

        <Ritual
          phase={phase}
          runId={runId}
          draws={draws}
          tieuDiem={laMobile ? tieuDiem : null}
          onChonLa={setTieuDiem}
          onPick={() => {
            // Hết lượt thì báo ngay, đừng để người dùng gõ xong câu hỏi rồi
            // mới bị chặn.
            if (hanMuc?.het_han_muc) {
              setLoi(thongDiepHetLuot(hanMuc))
              return
            }
            batDauThu() // bắt đầu thu entropy ngay khi mở ô câu hỏi
            setAskOpen(true)
          }}
          onShuffleComplete={khiXaoXong}
          onLanded={khiDap}
          onMove={() => {}}
        />

        {/* Trên mobile TRƯỚC ĐÂY tắt hẳn điều khiển camera. Nhưng ở pha `home`
            thì màn hình chỉ có mỗi bộ bài lơ lửng: không có mạch đọc để cuộn,
            không có cử chỉ vuốt đổi lá, cũng chưa thu entropy — tức không có gì
            để tranh chấp, mà lại đúng là lúc người ta muốn xoay xem bộ bài. Nên
            mobile được bật ở riêng pha đó.

            Từ `shuffling` trở đi thì tắt: lúc xáo cử chỉ đang được dùng để thu
            entropy, và sau khi trải bài thì vuốt ngang thuộc về việc đổi lá còn
            vuốt dọc thuộc về mạch đọc.

            maxDistance phải đủ rộng để không kẹp mất khoảng cách mà
            CameraTuChinh tính cho màn dọc (tới 15).

            KHÔNG đặt `target` theo ba lá: OrbitControls luôn xoay camera để
            nhìn về target, nên target=[0,1.25,0] sẽ khiến camera hếch lên và
            kéo ba lá về lại chính giữa màn — đúng thứ mà việc nâng lá đang cố
            tránh. Để target ở gốc thì hướng nhìn song song trục z, và lá nằm
            cao hơn tâm màn đúng bằng khoảng đã nâng. */}
        {(!laMobile || phase === 'home') && (
          <OrbitControls
            enablePan={false}
            enableDamping
            dampingFactor={0.08}
            minDistance={6}
            maxDistance={16}
            // Chặn lật qua đỉnh/đáy: xoay quá tay là mất hút bộ bài, mà trên
            // màn cảm ứng thì rất dễ quá tay.
            minPolarAngle={Math.PI * 0.16}
            maxPolarAngle={Math.PI * 0.84}
          />
        )}
        <EffectComposer>
          <Bloom
            mipmapBlur
            intensity={0.55}
            luminanceThreshold={0.32}
            luminanceSmoothing={0.25}
          />
        </EffectComposer>
      </Canvas>

      {askOpen && (
        <QuestionCloud
          onSubmit={batDau}
          onClose={() => {
            dungThu()
            setAskOpen(false)
          }}
        />
      )}

      {/* Chỉ nhắc khi sắp hết hoặc đã hết — còn nhiều thì không làm phiền. */}
      {phase === 'home' && hanMuc && hanMuc.con_lai <= NGUONG_NHAC && (
        <div className='ui han-muc'>
          {hanMuc.het_han_muc ? (
            <>
              Hết lượt hôm nay · làm mới sau{' '}
              {moTaThoiGianReset(hanMuc.giay_toi_khi_reset)}
            </>
          ) : (
            <>
              Còn <strong>{hanMuc.con_lai}</strong>/{hanMuc.gioi_han} lượt hôm
              nay
            </>
          )}
        </div>
      )}

      {/* Từ vòng múa thêm thứ hai trở đi thì đổi lời: chờ lâu mà lời nhắn vẫn
          y nguyên thì người dùng không phân biệt được "đang đẹp" với "hỏng
          rồi". Nói thật là đang chậm, và hạn chót ở HAN_BOC_MS sẽ chốt hạ. */}
      {phase === 'shuffling' && (
        <div className='ui status-pill'>
          <span className='dot' />{' '}
          {vongCho === 0
            ? 'Khẽ di tay trong lúc bài đang xáo…'
            : 'Vũ trụ đang bận một chút — bộ bài xáo thêm lượt nữa…'}
        </div>
      )}
      {phase === 'dealing' && (
        <div className='ui status-pill'>
          <span className='dot' /> Đang trao bài…
        </div>
      )}

      {/* Mobile: chấm chỉ báo lá đang ngắm. Bề mặt bắt cử chỉ vuốt nằm trong
          <ReadingPanel> (xem cuChiVuot bên dưới). Chỉ bật khi ba lá đã đáp
          xong, nếu không cử chỉ sẽ tranh chấp với lúc đang trao bài. */}
      {laMobile && phase === 'result' && draws && !daCuonXuong && (
        <ChiBaoLa
          soLa={draws.length}
          tieuDiem={tieuDiem}
          ten={draws.map((d) => d.card.name)}
          onDoi={setTieuDiem}
        />
      )}

      {(phase === 'result' || (phase === 'dealing' && khaiMo)) &&
        xemTruocReading && (
          <ReadingPanel
            reading={xemTruocReading}
            readingId={readingId}
            khaiMo={khaiMo}
            luanGiai={luanGiai}
            caveat={caveat}
            loi={loi}
            dangSuyNghi={dangSuyNghi}
            xongLuanGiai={xongLuanGiai}
            onLamLai={lamLai}
            onDoiTrangThaiCuon={setDaCuonXuong}
            cuChiVuot={cuChiVuot}
          />
        )}

      {/* Lời mời đi xuống phần chữ. Biến mất ngay khi người dùng bắt đầu cuộn. */}
      {laMobile && phase === 'result' && (
        <NutMoGiaiNghia
          hien={!daCuonXuong}
          dangCho={!xongLuanGiai}
          onMo={moGiaiNghia}
        />
      )}

      {/* Nút hỏi tiếp chỉ xuất hiện khi đã có bài luận giải trọn vẹn — hỏi
          thêm lúc luận giải còn đang chảy thì không có gì để bám vào. */}
      {xongLuanGiai && readingId && <ChatNoi readingId={readingId} />}

      {loi && phase === 'home' && (
        <div className='ui bao-loi'>
          {loi}
          <button className='bao-loi-thu-lai' onClick={() => setAskOpen(true)}>
            Bốc lại
          </button>
        </div>
      )}

      {phase !== 'home' && (
        <div className='ui disclaimer'>
          Công cụ phản tư &amp; giải trí — không thay thế tư vấn chuyên môn về
          sức khoẻ, tài chính hay pháp lý.
        </div>
      )}
    </>
  )
}
