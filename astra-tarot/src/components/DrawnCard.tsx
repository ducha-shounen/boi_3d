import { useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { TarotCard } from './TarotCard'
import { heSoLerp } from '../lib/nhipDong'
import type { Card } from '../data/cards'

const DEAL_DUR = 0.7
const SRC: [number, number, number] = [0, 1.55, 0] // bay ra từ bộ bài đang lùi lên
// Tốc độ trườn về chỗ mới khi đổi lá tiêu điểm (chế độ vuốt ngang trên mobile).
const TOC_DO_DOI_CHO = 5

export function DrawnCard({
  card,
  slot,
  scale = 0.5,
  delay,
  revealed,
  reversed = false,
  onClick,
  onLanded,
}: {
  card: Card
  /** Vị trí đích. Đổi giá trị này thì lá TRƯỜN tới chỗ mới, không nhảy. */
  slot: [number, number, number]
  /** Cỡ đích. Lá đang được xem thì to hơn hai lá kia. */
  scale?: number
  delay: number
  revealed: boolean
  /** Lá ngược thì dựng đầu xuống dưới, đúng như khi rút ra từ bộ bài thật. */
  reversed?: boolean
  onClick: () => void
  onLanded: () => void
}) {
  const g = useRef<THREE.Group>(null!)
  const timer = useRef(0)
  const landed = useRef(false)

  useFrame((_, delta) => {
    timer.current += delta
    const raw = (timer.current - delay) / DEAL_DUR
    const p = raw < 0 ? 0 : raw > 1 ? 1 : raw

    if (p < 1) {
      // --- Pha trao bài: bay theo vòng cung từ bộ bài ra chỗ của mình ---
      const e = p * p * (3 - 2 * p) // smoothstep
      const x = SRC[0] + (slot[0] - SRC[0]) * e
      const y = SRC[1] + (slot[1] - SRC[1]) * e + Math.sin(p * Math.PI) * 0.6
      const z = SRC[2] + (slot[2] - SRC[2]) * e + Math.sin(p * Math.PI) * 0.5
      g.current.position.set(x, y, z)
      g.current.rotation.z = Math.sin(p * Math.PI) * 0.5 * (1 - e) // xoáy nhẹ
      g.current.scale.setScalar(0.16 + (scale - 0.16) * e)
    } else {
      // --- Đã đáp: bám theo đích. Lerp chứ không gán cứng, để khi người dùng
      // vuốt đổi lá tiêu điểm thì ba lá TRƯỜN sang chỗ mới thay vì nhảy giật.
      const k = heSoLerp(delta, TOC_DO_DOI_CHO)
      g.current.position.x += (slot[0] - g.current.position.x) * k
      g.current.position.y += (slot[1] - g.current.position.y) * k
      g.current.position.z += (slot[2] - g.current.position.z) * k
      g.current.rotation.z += (0 - g.current.rotation.z) * k
      const s = g.current.scale.x + (scale - g.current.scale.x) * k
      g.current.scale.setScalar(s)
    }

    // lật bốc bài: wrapper xoay từ π (úp) về 0 (ngửa)
    const targetY = revealed ? 0 : Math.PI
    g.current.rotation.y += (targetY - g.current.rotation.y) * heSoLerp(delta, 7)

    if (!landed.current && p >= 1) {
      landed.current = true
      onLanded()
    }
  })

  const handle = (ev: ThreeEvent<MouseEvent>) => {
    ev.stopPropagation()
    if (landed.current) onClick()
  }

  return (
    <group ref={g} rotation={[0, Math.PI, 0]} onClick={handle}>
      {/* Nhóm trong xoay 180° cho lá ngược. Phải tách khỏi nhóm ngoài vì
          nhóm ngoài đang dùng rotation.z cho hiệu ứng xoáy lúc bay. */}
      <group rotation={[0, 0, reversed ? Math.PI : 0]}>
        <TarotCard card={card} flipped={false} />
      </group>
    </group>
  )
}
