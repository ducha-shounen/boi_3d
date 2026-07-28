import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { makeBackMaterial } from '../lib/textures'
import { makeBodyGeometry, makeFaceGeometry, CARD_D } from '../lib/cardGeometry'
import { pickMoves, ALL_MOVES } from '../lib/shuffleMoves'
import { heSoLerp } from '../lib/nhipDong'
import { SHUFFLE_MS } from '../lib/api'

const DECK_N = 40
const DECK_SCALE = 0.52
const STACK_GAP_Z = 0.012
const GAP = 0.32 // khoảng nghỉ giữa hai thao tác (cả bộ về chồng gọn)

// Số thao tác mỗi lượt. Ba chứ không phải bốn: bốn thao tác dài 2.4–3.0s cộng
// khoảng nghỉ ra thành 11.8–14.2 giây, trong khi RitualPage trao bài ở đúng
// SHUFFLE_MS = 8.5s — nghĩa là thao tác thứ ba LUÔN bị cắt ngang giữa chừng.
const SO_THAO_TAC = 3

// Ngón tay xê dịch quá ngần này (px) thì coi là đang xoay camera chứ không phải
// chạm vào bộ bài.
const NGUONG_CHAM = 8


export function ShuffleDeck({
  runId,
  playing,
  retreat,
  onComplete,
  onMove,
  demoIndex = null,
  idle = false,
  onPick,
}: {
  runId: number
  playing: boolean
  retreat: boolean
  onComplete: () => void
  onMove?: (label: string | null) => void
  demoIndex?: number | null
  idle?: boolean // ở home: rung rinh lơ lửng + có thể chạm vào
  onPick?: () => void // chạm vào bộ bài (chỉ khi idle)
}) {
  const deckRef = useRef<THREE.Group>(null!)
  const cardRefs = useRef<THREE.Group[]>([])
  const startRef = useRef<number | null>(null)
  const doneRef = useRef(false)
  const retreatRef = useRef(0)
  const activeSegRef = useRef<number>(-2)
  const diemCham = useRef<{ x: number; y: number } | null>(null)

  const { bodyGeo, faceGeo, bodyMat, backMat } = useMemo(() => {
    const backMat = makeBackMaterial()
    backMat.transparent = true
    return {
      bodyGeo: makeBodyGeometry(),
      faceGeo: makeFaceGeometry(),
      bodyMat: new THREE.MeshPhysicalMaterial({
        color: 0x1a1830,
        metalness: 0.35,
        roughness: 0.5,
        clearcoat: 0.3,
        clearcoatRoughness: 0.4,
        transparent: true,
      }),
      backMat,
    }
  }, [])

  useEffect(
    () => () => {
      bodyGeo.dispose()
      faceGeo.dispose()
      bodyMat.dispose()
      // Chỉ dispose bản thân material. Bốn map của mặt sau nay dùng chung cho
      // mọi lá (xem makeBackMaterial) — dispose chúng ở đây là làm trắng mặt
      // sau của ba lá vừa trao.
      backMat.dispose()
    },
    [bodyGeo, faceGeo, bodyMat, backMat],
  )

  // Vũ đạo cho lượt xáo hiện tại: rút vài thao tác, xếp thành mốc thời gian,
  // rồi CO GIÃN cả mốc lẫn thời lượng cho vừa đúng SHUFFLE_MS.
  //
  // Mỗi thao tác dài ngắn khác nhau và được rút ngẫu nhiên, nên nếu để nguyên
  // thì tổng thời lượng mỗi lượt một khác — chẳng liên quan gì tới lúc
  // RitualPage trao bài. Hệ quả ở bản trước: đúng giây thứ 8.5 bộ bài đang văng
  // rộng nhất thì `playing` tắt, 40 lá đảo chiều lao về chồng gọn trong khi cả
  // nhóm đang bay lên — vận tốc gãy khúc, mắt đọc ra thành giật.
  //
  // Neo tổng vào SHUFFLE_MS thì đoạn nghỉ cuối (GAP + 0.4, co lại còn ~0.6s)
  // rơi đúng vào lúc trao bài: bộ bài đã gọn và đứng yên, rồi mới bay ra. Đoạn
  // nghỉ đó cũng là biên an toàn cho vài khung hình lệch giữa hai đồng hồ —
  // clock của R3F và setTimeout trong RitualPage không khởi động cùng lúc.
  const seq = useMemo(() => {
    const moves = pickMoves(SO_THAO_TAC)
    let cursor = 0.5 // giữ chồng gọn một nhịp trước khi vào
    const segs = moves.map((m) => {
      const t0 = cursor
      const t1 = cursor + m.dur
      cursor = t1 + GAP
      return { t0, t1, dur: m.dur, fn: m.fn, label: m.label }
    })

    const tho = cursor + 0.4
    const dich = SHUFFLE_MS / 1000
    const heSo = dich / tho // ~0.78–0.94: nhanh hơn một chút, vẫn đọc được động tác
    return {
      segs: segs.map((s) => ({
        ...s,
        t0: s.t0 * heSo,
        t1: s.t1 * heSo,
        dur: s.dur * heSo,
      })),
      total: dich,
    }
  }, [runId])

  // reset đồng hồ mỗi khi bắt đầu lượt mới / đổi demo
  useEffect(() => {
    startRef.current = null
    doneRef.current = false
    activeSegRef.current = -2
  }, [runId, playing, demoIndex])

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime()

    // ── chế độ DEMO: lặp một thao tác được chọn ──
    if (demoIndex !== null && demoIndex >= 0 && demoIndex < ALL_MOVES.length) {
      if (startRef.current === null) startRef.current = t
      const move = ALL_MOVES[demoIndex]
      const cyc = move.dur + 0.5 // dur + nhịp nghỉ ở chồng gọn
      const tm = (t - startRef.current) % cyc
      const inMove = tm < move.dur
      const q = inMove ? tm / move.dur : 0
      for (let i = 0; i < cardRefs.current.length; i++) {
        const c = cardRefs.current[i]
        if (!c) continue
        const sz = (i - (DECK_N - 1) / 2) * STACK_GAP_Z
        if (inMove) {
          const d = move.fn(i, DECK_N, q)
          c.position.set(d.pos[0], d.pos[1], sz + d.pos[2])
          c.rotation.set(d.rot[0], d.rot[1], d.rot[2])
        } else {
          c.position.set(0, 0, sz)
          c.rotation.set(0, 0, 0)
        }
      }
      if (deckRef.current) {
        const spin = Math.sin(t * 0.25) * 0.08
        deckRef.current.position.set(0, Math.sin(t * 0.6) * 0.06, 0)
        deckRef.current.rotation.set(0, spin, 0)
        deckRef.current.scale.setScalar(DECK_SCALE)
      }
      bodyMat.opacity = 1
      backMat.opacity = 1
      return
    }

    if (playing && startRef.current === null) startRef.current = t
    const elapsed = playing && startRef.current !== null ? t - startRef.current : 0

    // thao tác đang chạy
    let active = -1
    for (let s = 0; s < seq.segs.length; s++) {
      if (elapsed >= seq.segs[s].t0 && elapsed <= seq.segs[s].t1) {
        active = s
        break
      }
    }
    if (active !== activeSegRef.current) {
      activeSegRef.current = active
      onMove?.(active >= 0 ? seq.segs[active].label : null)
    }

    const seg = active >= 0 ? seq.segs[active] : null
    const q = seg ? (elapsed - seg.t0) / seg.dur : 0

    for (let i = 0; i < cardRefs.current.length; i++) {
      const c = cardRefs.current[i]
      if (!c) continue
      const sz = (i - (DECK_N - 1) / 2) * STACK_GAP_Z
      if (seg) {
        const d = seg.fn(i, DECK_N, q)
        c.position.set(d.pos[0], d.pos[1], sz + d.pos[2])
        c.rotation.set(d.rot[0], d.rot[1], d.rot[2])
      } else {
        // về chồng gọn (mượt khi nhàn rỗi / giữa hai thao tác)
        const k = playing ? 1 : heSoLerp(delta, 6)
        c.position.x += (0 - c.position.x) * k
        c.position.y += (0 - c.position.y) * k
        c.position.z += (sz - c.position.z) * k
        c.rotation.x += (0 - c.rotation.x) * k
        c.rotation.y += (0 - c.rotation.y) * k
        c.rotation.z += (0 - c.rotation.z) * k
      }
    }

    if (playing && !doneRef.current && elapsed >= seq.total) {
      doneRef.current = true
      onMove?.(null)
      onComplete()
    }

    // rút bộ bài về góc trên khi đã trao bài
    retreatRef.current += ((retreat ? 1 : 0) - retreatRef.current) * heSoLerp(delta, 4)
    const r = retreatRef.current
    if (deckRef.current) {
      // ở home (idle): rung rinh mạnh hơn để mời gọi chạm vào
      const trem = idle ? 1 : 0
      const bob =
        (Math.sin(t * 0.6) * 0.06 + trem * Math.sin(t * 2.3) * 0.035) * (1 - r)
      const swayX = trem * Math.sin(t * 1.7 + 1.3) * 0.03 * (1 - r)
      const spin = Math.sin(t * 0.25) * 0.08 * (1 - r)
      const tilt = trem * Math.sin(t * 1.9) * 0.05 * (1 - r)
      deckRef.current.position.set(swayX, bob + r * 2.15, -r * 0.8)
      deckRef.current.rotation.set(-r * 0.35 + tilt, spin, trem * Math.sin(t * 1.4) * 0.04)
      const s = DECK_SCALE * (1 - 0.55 * r)
      deckRef.current.scale.setScalar(s)
    }
    const op = 1 - 0.35 * r
    bodyMat.opacity = op
    backMat.opacity = op
  })

  return (
    <group
      ref={deckRef}
      scale={DECK_SCALE}
      // Ghi lại chỗ đặt ngón để phân biệt CHẠM với XOAY. Từ khi OrbitControls
      // được bật ở pha home trên mobile, một cú xoay kết thúc trên bộ bài vẫn
      // sinh ra click — không chặn thì xoay xong là ô câu hỏi bật lên.
      onPointerDown={
        idle && onPick
          ? (e) => {
              diemCham.current = { x: e.clientX, y: e.clientY }
            }
          : undefined
      }
      onClick={
        idle && onPick
          ? (e) => {
              const d = diemCham.current
              diemCham.current = null
              if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > NGUONG_CHAM) {
                return // đây là kéo xoay, không phải chạm
              }
              e.stopPropagation()
              onPick()
            }
          : undefined
      }
      onPointerOver={idle && onPick ? () => (document.body.style.cursor = 'pointer') : undefined}
      onPointerOut={idle && onPick ? () => (document.body.style.cursor = 'auto') : undefined}
    >
      {Array.from({ length: DECK_N }, (_, i) => (
        <group
          key={i}
          ref={(el) => {
            if (el) cardRefs.current[i] = el
          }}
        >
          <mesh geometry={bodyGeo} material={bodyMat} />
          <mesh
            geometry={faceGeo}
            material={backMat}
            position={[0, 0, CARD_D / 2 + 0.008]}
          />
          <mesh
            geometry={faceGeo}
            material={backMat}
            position={[0, 0, -(CARD_D / 2 + 0.008)]}
            rotation={[0, Math.PI, 0]}
          />
        </group>
      ))}
    </group>
  )
}
