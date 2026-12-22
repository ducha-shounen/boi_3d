// Trang nghi thức — toàn bộ vòng đời một lượt xem bài.
//
// TIMELINE (giữ nguyên vũ đạo xáo bài 8.5s đã có):
//   t=0      gửi câu hỏi → pha 'shuffling', bắt đầu thu entropy
//   t=2600   lấy entropy → POST /tarot/draw → có 3 lá → MỞ NGAY luồng khai mở
//   t≈6000   khai mở xong → MỞ NGAY luồng luận giải (không đợi lá đáp)
//   t=8500   ShuffleDeck báo vũ đạo chạy trọn → trao bài (chỉ khi đã có lá)
//   t≈9700   3 lá đáp xuống → pha 'result'
//   xong     luận giải xong + pha 'result' → hiện ô hỏi tiếp
//
// Nếu /draw chậm hơn 8.5s: KHÔNG trao bài, mà tăng runId để ShuffleDeck chạy
// một vũ đạo mới — bộ bài tiếp tục múa thay vì đứng hình. Lá về giữa vòng đó
// thì ĐỢI HẾT VÒNG rồi mới trao, chứ không cắt ngang động tác.
//
// MỐC TRAO BÀI LÀ `onShuffleComplete` CỦA ShuffleDeck, không phải setTimeout:
// ShuffleDeck báo sau MỖI vòng nên lá về muộn vẫn được trao ở cuối vòng kế
// tiếp. Hẹn giờ riêng thì lá về muộn sẽ kẹt vĩnh viễn ở pha 'shuffling'.

import { memo, useCallback, useEffect, useRef, useState, type ComponentProps } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls, Environment, PerformanceMonitor } from '@react-three/drei'
import { EffectComposer, Bloom } from '@react-three/postprocessing'
import { CameraFraming } from '../components/CameraFraming'
import {
  clearPrebuiltFronts,
  prebuildFront,
  PrecompileCards,
  UploadPrebuiltFaces,
} from '../components/TarotCard'
import { Ritual, type RitualPhase } from '../components/Ritual'
import { QuestionCloud } from '../components/QuestionCloud'
import { ReadingPanel } from '../components/ReadingPanel'
import { ChatButton } from '../components/ChatButton'
import { CardIndicator, useHorizontalSwipe } from '../components/CardSwipeNav'
import { OpenReadingButton } from '../components/OpenReadingButton'
import { startCapture, stopCapture, getEntropy } from '../lib/entropy'
import { loadCardImage } from '../lib/loadCardImage'
import { useAuth } from '../lib/auth'
import {
  clearCurrentReading,
  loadCurrentReading,
  saveCurrentReading,
} from '../lib/currentReading'
import {
  drawCards,
  getQuota,
  describeResetTime,
  toDraws,
  streamOpening,
  streamInterpretation,
  previewReading,
  ENTROPY_WINDOW_MS,
  SHUFFLE_MS,
  type Draw,
  type Quota,
  type Reading,
} from '../lib/api'

// Hạn chót cho POST /tarot/draw = đúng hai vòng vũ đạo. Quá đó thì backend
// không phải "chậm" mà là hỏng, để bộ bài múa tiếp chỉ tổ giấu lỗi.
const HAN_BOC_MS = SHUFFLE_MS * 2

// Ngưỡng bắt đầu nhắc "sắp hết lượt".
const WARNING_THRESHOLD = 3

function quotaExhaustedMessage(hm: Quota): string {
  if (hm.limit === 0) {
    return 'Tài khoản của bạn chưa được mở quyền bốc bài. Hãy liên hệ người quản lý hệ thống nhé.'
  }
  return `Hôm nay bạn đã xem hết ${hm.limit} lượt. Hạn mức làm mới sau ${describeResetTime(hm.seconds_until_reset)}.`
}

/** Màn cảm ứng hẹp — quyết định một lần lúc mount là đủ. */
function isMobileDevice(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(max-width: 820px), (pointer: coarse)').matches
}

const noop = () => {}

// Safari chưa có requestIdleCallback.
const whenIdle = (f: () => void) =>
  'requestIdleCallback' in window ? requestIdleCallback(() => f()) : setTimeout(f, 0)

type SceneProps = Omit<ComponentProps<typeof Ritual>, 'onMove'> & {
  isMobile: boolean
  isDealing: boolean
  warmShaders: boolean
}

// memo + handler ổn định: chữ SSE chảy về hàng chục lần mỗi giây và mỗi lần là
// RitualPage render lại; không chặn ở đây thì cả cây 3D cũng reconcile theo.
const Scene = memo(function Scene({
  isMobile,
  isDealing,
  warmShaders,
  phase,
  runId,
  draws,
  focusIndex,
  onSelectCard,
  onPick,
  onShuffleComplete,
  onLanded,
}: SceneProps) {
  // 0 = đủ hiệu ứng, 1 = dpr 1, 2 = tắt luôn bloom. Chỉ giảm, không tăng lại:
  // tăng-giảm qua lại làm cảnh nhấp nháy chất lượng giữa chừng nghi thức.
  const [degrade, setDegrade] = useState(0)
  return (
    <Canvas
      camera={{ position: [0, 0, 8.4], fov: 35 }}
      // antialias của canvas vô ích khi đã có EffectComposer: cảnh vẽ vào render
      // target riêng của composer, MSAA phải đặt ở đó (mặc định 8 mẫu — quá nặng).
      gl={{ antialias: false }}
      // Chặn dpr: điện thoại đời mới có dpr 3-4, render ở mức đó chỉ tốn pin
      // và tụt khung hình mà mắt không thấy khác.
      dpr={degrade > 0 ? 1 : isMobile ? [1, 1.5] : [1, 2]}
    >
      <PerformanceMonitor onDecline={() => setDegrade((d) => Math.min(d + 1, 2))} />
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
      <CameraFraming
        isDealing={isDealing}
        singleCardMode={isMobile && isDealing}
        recenter={isMobile && phase !== 'home'}
      />

      <PrecompileCards start={warmShaders} />
      <UploadPrebuiltFaces />
      <Ritual
        phase={phase}
        runId={runId}
        draws={draws}
        focusIndex={focusIndex}
        onSelectCard={onSelectCard}
        onPick={onPick}
        onShuffleComplete={onShuffleComplete}
        onLanded={onLanded}
        onMove={noop}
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
          CameraFraming tính cho màn dọc (tới 15).

          KHÔNG đặt `target` theo ba lá: OrbitControls luôn xoay camera để
          nhìn về target, nên target=[0,1.25,0] sẽ khiến camera hếch lên và
          kéo ba lá về lại chính giữa màn — đúng thứ mà việc nâng lá đang cố
          tránh. Để target ở gốc thì hướng nhìn song song trục z, và lá nằm
          cao hơn tâm màn đúng bằng khoảng đã nâng. */}
      {(!isMobile || phase === 'home') && (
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
      {degrade < 2 && (
        <EffectComposer multisampling={isMobile ? 2 : 4}>
          <Bloom
            mipmapBlur
            intensity={0.55}
            luminanceThreshold={0.32}
            luminanceSmoothing={0.25}
          />
        </EffectComposer>
      )}
    </Canvas>
  )
})

export function RitualPage() {
  const [isMobile] = useState(isMobileDevice)
  const { user } = useAuth()
  const userId = user?.id ?? ''
  // Rời trang rồi quay lại: vào thẳng pha kết quả, ba lá tự bay ra chỗ cũ. Không
  // qua 'dealing' để chữ và ô hỏi khỏi phải chờ cảnh 3D tải xong sau F5.
  const [restored] = useState(() => loadCurrentReading(userId))
  const [phase, setPhase] = useState<RitualPhase>(restored ? 'result' : 'home')
  const [askOpen, setAskOpen] = useState(false)
  const [runId, setRunId] = useState(0)
  const [question, setQuestion] = useState(restored?.question ?? '')
  const [draws, setDraws] = useState<Draw[] | null>(() =>
    restored ? toDraws(restored.cards) : null,
  )
  const [readingId, setReadingId] = useState<string | null>(restored?.readingId ?? null)

  const [opening, setOpening] = useState('')
  const [interpretation, setInterpretation] = useState('')
  const [caveat, setCaveat] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isThinking, setIsThinking] = useState(false)
  const [openingDone, setOpeningDone] = useState(false)
  const [interpretationDone, setInterpretationDone] = useState(false)
  const [quota, setQuota] = useState<Quota | null>(null)
  // >0 nghĩa là đang chờ lâu bất thường — dùng để đổi lời trên pill.
  const [vongCho, setVongCho] = useState(0)

  const loadQuota = useCallback(() => {
    void getQuota()
      .then(setQuota)
      .catch(() => {})
  }, [])
  useEffect(loadQuota, [loadQuota])

  const landed = useRef(0)
  const hasDealt = useRef(restored !== null)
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
  const openedStreams = useRef<Set<string>>(new Set())
  const allLanded = useRef(false)

  const cleanup = useCallback(() => {
    if (traoTimer.current) clearTimeout(traoTimer.current)
    traoTimer.current = null
    if (drawTimer.current) clearTimeout(drawTimer.current)
    drawTimer.current = null
    abort.current?.abort()
    bocAbort.current?.abort()
    bocAbort.current = null
    stopCapture()
    clearPrebuiltFronts()
  }, [])

  useEffect(() => cleanup, [cleanup])

  const dealCards = useCallback(() => {
    if (hasDealt.current) return
    hasDealt.current = true
    if (traoTimer.current) clearTimeout(traoTimer.current)
    traoTimer.current = null
    setPhase('dealing')
  }, [])

  /** Đặt lá vào cả state (để vẽ) lẫn ref (để callback trong useFrame đọc). */
  const datDraws = useCallback((d: Draw[] | null) => {
    drawsRef.current = d
    setDraws(d)
  }, [])

  // Mốc trao bài duy nhất: có lá thì trao, chưa có thì múa thêm một vòng rồi
  // hỏi lại — lá về giữa chừng luôn được đợi hết động tác đang dở.
  const khiXaoXong = useCallback(() => {
    if (hasDealt.current) return
    if (drawsRef.current) return dealCards()
    setRunId((r) => r + 1)
    setVongCho((v) => v + 1)
  }, [dealCards])

  /**
   * Lưới an toàn, bật khi đã có lá trong tay.
   *
   * `khiXaoXong` chạy trong useFrame, tức phụ thuộc vào việc Canvas còn vẽ.
   * Mất WebGL context hay tab bị ẩn quá lâu là nó im luôn, và người dùng lại
   * kẹt đúng kiểu cũ. Quá hai vòng vũ đạo mà vẫn chưa trao thì trao thẳng —
   * cắt ngang động tác còn hơn đứng hình.
   */
  const moLuoiAnToan = useCallback(() => {
    if (traoTimer.current || hasDealt.current) return
    traoTimer.current = setTimeout(() => {
      traoTimer.current = null
      dealCards()
    }, SHUFFLE_MS * 2)
  }, [dealCards])

  // Mở luồng khai mở ngay khi có lá — chữ chảy trong lúc hiệu ứng xáo còn chạy.
  const openOpeningStream = useCallback((readingId: string) => {
    const key = `${readingId}:khai_mo`
    if (openedStreams.current.has(key)) return
    openedStreams.current.add(key)

    void streamOpening(
      readingId,
      {
        onChunk: (d) => setOpening((s) => s + d),
        onError: (m) => {
          setError(m)
          setOpeningDone(true)
        },
        onDone: () => setOpeningDone(true),
      },
      abort.current?.signal,
    )
  }, [])

  // Chữ cũng lấy lại qua luồng: server phát lại bản đã lưu, hoặc cho nghe tiếp
  // bài đang viết dở.
  useEffect(() => {
    if (!restored) return
    abort.current = new AbortController()
    openedStreams.current.clear()
    openOpeningStream(restored.readingId)
  }, [restored, openOpeningStream])

  const openInterpretationStream = useCallback((readingId: string) => {
    const key = `${readingId}:luan_giai`
    if (openedStreams.current.has(key)) return
    openedStreams.current.add(key)

    setIsThinking(true)
    void streamInterpretation(
      readingId,
      {
        onThinking: () => setIsThinking(true),
        onChunk: (d) => {
          setIsThinking(false)
          setInterpretation((s) => s + d)
        },
        onCaveat: (t) => setCaveat(t),
        onError: (m) => {
          setError(m)
          setIsThinking(false)
          setInterpretationDone(true)
        },
        onDone: () => {
          setIsThinking(false)
          setInterpretationDone(true)
        },
      },
      abort.current?.signal,
    )
  }, [])

  const handlePick = useCallback(() => {
    // Hết lượt thì báo ngay, đừng để người dùng gõ xong câu hỏi rồi mới bị chặn.
    if (quota?.exhausted) {
      setError(quotaExhaustedMessage(quota))
      return
    }
    startCapture() // bắt đầu thu entropy ngay khi mở ô câu hỏi
    setAskOpen(true)
  }, [quota])

  // Bắt đầu một lượt.
  const startRun = useCallback(
    (question: string) => {
      cleanup()
      clearCurrentReading(userId)
      abort.current = new AbortController()
      openedStreams.current.clear()

      setQuestion(question)
      datDraws(null)
      setReadingId(null)
      setOpening('')
      setInterpretation('')
      setCaveat(null)
      setError(null)
      setOpeningDone(false)
      setInterpretationDone(false)
      setAskOpen(false)
      setVongCho(0)
      landed.current = 0
      hasDealt.current = false
      allLanded.current = false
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
        const drawAbort = new AbortController()
        bocAbort.current = drawAbort
        let quaHan = false
        const hanTimer = setTimeout(() => {
          quaHan = true
          drawAbort.abort()
        }, HAN_BOC_MS)

        try {
          const result = await drawCards(question, getEntropy(), drawAbort.signal)
          stopCapture()
          const newDraws = toDraws(result.cards)
          // Nạp ảnh ba lá ngay bây giờ (~5s trước lúc trao bài) rồi dựng sẵn mặt
          // lá lúc trình duyệt rảnh, mỗi lá một lượt cho khỏi dồn khung hình.
          // Bỏ lượt / rời trang trước khi kịp dựng thì thôi: cleanup() đã dọn bộ
          // đệm, dựng thêm lúc đó là ~36MB canvas mỗi lá nằm chết tới lượt sau.
          const runSignal = abort.current?.signal
          newDraws.forEach(
            (d) =>
              void loadCardImage(d.card.id).then(() =>
                whenIdle(() => {
                  if (!runSignal?.aborted) prebuildFront(d.card)
                }),
              ),
          )
          datDraws(newDraws)
          setReadingId(result.reading_id)
          saveCurrentReading(userId, {
            readingId: result.reading_id,
            question,
            cards: result.cards,
          })
          openOpeningStream(result.reading_id)
          loadQuota()
          moLuoiAnToan()
        } catch (err) {
          // Đọc thẳng `.name`: fetch ném ra DOMException chứ không phải Error,
          // và quan hệ instanceof giữa hai lớp đó không đáng để đặt cược.
          const laHuy = (err as { name?: string } | null)?.name === 'AbortError'
          // Bỏ lượt giữa chừng thì lượt này coi như chưa từng có: đừng đụng
          // vào state, vì lượt MỚI có thể đã bắt đầu chạy rồi.
          if (laHuy && !quaHan) return

          loadQuota() // có thể vừa bị chặn vì hết hạn mức
          stopCapture()
          // KHÔNG rơi về bốc bài phía client — sẽ phá mạch seed/kiểm chứng.
          setError(
            quaHan
              ? 'Vũ trụ chưa kịp trả lời. Thử bốc lại một lượt nhé.'
              : err instanceof Error
                ? err.message
                : 'Không bốc được bài, thử lại nhé.',
          )
          setPhase('home')
        } finally {
          clearTimeout(hanTimer)
          if (bocAbort.current === drawAbort) bocAbort.current = null
        }
      }, ENTROPY_WINDOW_MS)
    },
    [cleanup, openOpeningStream, datDraws, moLuoiAnToan, loadQuota, userId],
  )

  const handleLanded = useCallback(() => {
    landed.current += 1
    if (landed.current >= 3) {
      allLanded.current = true
      setPhase('result')
    }
  }, [])

  // Khai mở xong là gọi luận giải ngay, không đợi lá đáp: prompt luận giải cần
  // lịch sử khai mở, còn chữ về sớm thì nằm sẵn trong state chờ bảng đọc hiện.
  useEffect(() => {
    if (!readingId || !openingDone || error) return
    openInterpretationStream(readingId)
  }, [readingId, openingDone, error, openInterpretationStream])

  // Mobile: xem từng lá một, phần chữ nằm sẵn bên dưới mạch cuộn
  // Trên màn dọc, bày ba lá cùng lúc thì mỗi lá chỉ còn bằng con tem — không
  // thấy được hoa văn, mà đó lại là thứ đẹp nhất của bộ bài.
  const [focusIndex, setFocusIndex] = useState(1) // bắt đầu ở lá Hiện tại
  const [hasScrolledDown, setHasScrolledDown] = useState(false)

  // Mỗi lượt mới thì đưa lại về lá giữa và thu phần chữ lại.
  useEffect(() => {
    setFocusIndex(1)
    setHasScrolledDown(false)
  }, [runId])

  const scrollToReading = useCallback(() => {
    document
      .querySelector('.doc-bai-than')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const restart = useCallback(() => {
    cleanup()
    clearCurrentReading(userId)
    hasDealt.current = false
    setPhase('home')
    datDraws(null)
    setReadingId(null)
    setQuestion('')
    setOpening('')
    setInterpretation('')
    setCaveat(null)
    setError(null)
    setOpeningDone(false)
    setInterpretationDone(false)
    setVongCho(0)
    openedStreams.current.clear()
  }, [cleanup, datDraws, userId])

  const previewedReading: Reading | null = draws
    ? previewReading(question, draws)
    : null

  // Ba lá đã (hoặc đang) rời bộ bài ra chỗ của mình.
  const isDealing = phase === 'dealing' || phase === 'result'

  // Cử chỉ vuốt ngang đổi lá. Hook phải gọi vô điều kiện, nên điều kiện bật
  // nằm trong `bat` chứ không phải ở chỗ gọi.
  const swipeGesture = useHorizontalSwipe({
    cardCount: draws?.length ?? 0,
    focusIndex,
    onChange: setFocusIndex,
    enabled: isMobile && phase === 'result' && draws !== null,
  })

  return (
    <>
      <Scene
        isMobile={isMobile}
        isDealing={isDealing}
        warmShaders={askOpen}
        phase={phase}
        runId={runId}
        draws={draws}
        focusIndex={isMobile ? focusIndex : null}
        onSelectCard={setFocusIndex}
        onPick={handlePick}
        onShuffleComplete={khiXaoXong}
        onLanded={handleLanded}
      />

      {askOpen && (
        <QuestionCloud
          onSubmit={startRun}
          onClose={() => {
            stopCapture()
            setAskOpen(false)
          }}
        />
      )}

      {/* Chỉ nhắc khi sắp hết hoặc đã hết — còn nhiều thì không làm phiền. */}
      {phase === 'home' && quota && quota.remaining <= WARNING_THRESHOLD && (
        <div className='ui han-muc'>
          {quota.exhausted ? (
            <>
              Hết lượt hôm nay · làm mới sau{' '}
              {describeResetTime(quota.seconds_until_reset)}
            </>
          ) : (
            <>
              Còn <strong>{quota.remaining}</strong>/{quota.limit} lượt hôm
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
          <ReadingPanel> (xem swipeGesture bên dưới). Chỉ bật khi ba lá đã đáp
          xong, nếu không cử chỉ sẽ tranh chấp với lúc đang trao bài. */}
      {isMobile && phase === 'result' && draws && !hasScrolledDown && (
        <CardIndicator
          cardCount={draws.length}
          focusIndex={focusIndex}
          names={draws.map((d) => d.card.name)}
          onChange={setFocusIndex}
        />
      )}

      {(phase === 'result' || (phase === 'dealing' && opening)) &&
        previewedReading && (
          <ReadingPanel
            reading={previewedReading}
            readingId={readingId}
            opening={opening}
            interpretation={interpretation}
            caveat={caveat}
            error={error}
            isThinking={isThinking}
            interpretationDone={interpretationDone}
            onRestart={restart}
            onScrollStateChange={setHasScrolledDown}
            swipeGesture={swipeGesture}
          />
        )}

      {/* Lời mời đi xuống phần chữ. Biến mất ngay khi người dùng bắt đầu cuộn. */}
      {isMobile && phase === 'result' && (
        <OpenReadingButton
          visible={!hasScrolledDown}
          pending={!interpretationDone}
          onOpen={scrollToReading}
        />
      )}

      {/* Nút hỏi tiếp chỉ xuất hiện khi đã có bài luận giải trọn vẹn — hỏi
          thêm lúc luận giải còn đang chảy thì không có gì để bám vào. */}
      {phase === 'result' && interpretationDone && readingId && (
        <ChatButton readingId={readingId} />
      )}

      {error && phase === 'home' && (
        <div className='ui bao-loi'>
          {error}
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
