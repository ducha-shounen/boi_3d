import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Float } from '@react-three/drei'
import * as THREE from 'three'
import { makeFrontMaterial, makeBackMaterial, makeStarLayer } from '../lib/textures'
import { loadCardImage, peekCardImage } from '../lib/loadCardImage'
import { lerpFactor } from '../lib/easing'
import { makeBodyGeometry, makeFaceGeometry, CARD_D } from '../lib/cardGeometry'
import type { Card } from '../data/cards'

// giải phóng material mặt trước + toàn bộ texture của nó
function disposeFront(mat: THREE.MeshPhysicalMaterial | null) {
  if (!mat) return
  mat.map?.dispose()
  mat.emissiveMap?.dispose()
  mat.metalnessMap?.dispose()
  mat.roughnessMap?.dispose()
  mat.clearcoatMap?.dispose()
  mat.dispose()
}

const makeBodyMaterial = () =>
  new THREE.MeshPhysicalMaterial({
    color: 0x1a1830,
    metalness: 0.35,
    roughness: 0.5,
    clearcoat: 0.3,
    clearcoatRoughness: 0.4,
    envMapIntensity: 0.6,
  })

/**
 * Biên dịch trước đủ 4 shader của một lá (thân, mặt trước, mặt sau, lớp sao) —
 * đo trên PRD: 4 program mới biên dịch ngay lúc trao bài, đứng hình tổng ~700ms.
 * compileAsync dùng KHR_parallel_shader_compile nên không chặn luồng chính.
 * Material phải sống tới khi lá thật đã vẽ (`keep`): three huỷ program khi
 * không còn material nào dùng nó.
 */
export function PrecompileCardFace({ card, keep }: { card: Card | null; keep: boolean }) {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    if (!card || !keep) return
    const bodyGeo = makeBodyGeometry()
    const artGeo = makeFaceGeometry()
    const body = makeBodyMaterial()
    const front = makeFrontMaterial(card, peekCardImage(card.id))
    const back = makeBackMaterial()
    const holder = new THREE.Scene()
    for (const m of [front, back, makeStarLayer().material]) holder.add(new THREE.Mesh(artGeo, m))
    holder.add(new THREE.Mesh(bodyGeo, body))
    // Khoá program gồm cả đích vẽ (tone mapping, không gian màu): có bloom thì
    // cảnh vẽ vào render target của EffectComposer, tắt bloom thì vẽ thẳng ra
    // màn hình — biên dịch cả hai. compileAsync tính program đồng bộ ngay trong
    // lời gọi nên chỉ cần gắn target quanh nó.
    // HalfFloat như target của EffectComposer: ANGLE (D3D) dựng biến thể shader
    // theo định dạng đích vẽ, lệch định dạng là nó biên dịch lại lúc vẽ thật.
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
    const prev = gl.getRenderTarget()
    gl.setRenderTarget(rt)
    void gl.compileAsync(holder, camera, scene)
    gl.setRenderTarget(null)
    void gl.compileAsync(holder, camera, scene)
    gl.setRenderTarget(prev)
    // Lớp sao và bốn map của mặt sau là của chung — chỉ dispose material riêng.
    return () => {
      rt.dispose()
      bodyGeo.dispose()
      artGeo.dispose()
      body.dispose()
      back.dispose()
      disposeFront(front)
    }
  }, [card, keep, gl, scene, camera])
  return null
}

export function TarotCard({ card, flipped }: { card: Card; flipped: boolean }) {
  const group = useRef<THREE.Group>(null!)

  const { bodyGeo, artGeo } = useMemo(
    () => ({ bodyGeo: makeBodyGeometry(), artGeo: makeFaceGeometry() }),
    [],
  )

  const back = useMemo(() => makeBackMaterial(), [])
  const stars = useMemo(() => makeStarLayer(), [])
  const bodyMat = useMemo(makeBodyMaterial, [])

  // material mặt trước dựng theo lá; ảnh AI nạp bất đồng bộ sẽ thay vào
  const [front, setFront] = useState<THREE.MeshPhysicalMaterial | null>(null)

  useEffect(() => {
    // Ảnh đã nạp sẵn (RitualPage nạp ngay khi /draw trả lá) thì dựng một lần có
    // ảnh luôn; chưa có thì dựng bản giữ chỗ để không có khung trống.
    const cached = peekCardImage(card.id)
    const first = makeFrontMaterial(card, cached)
    setFront((prev) => {
      disposeFront(prev)
      return first
    })
    if (cached !== undefined) return

    let alive = true
    // thử nạp ảnh AI; có thì dựng lại material với ảnh
    loadCardImage(card.id).then((img) => {
      if (!alive || !img) return
      const withImg = makeFrontMaterial(card, img)
      setFront((prev) => {
        disposeFront(prev)
        return withImg
      })
    })

    return () => {
      alive = false
    }
  }, [card])

  // dọn khi unmount
  //
  // `stars` KHÔNG nằm trong danh sách này: lớp sao nay dùng chung cho mọi lá và
  // sống suốt vòng đời trang. `back` thì dispose được vì mỗi lá giữ một
  // material riêng — nhưng chỉ material, bốn map bên trong là của chung.
  useEffect(
    () => () => {
      setFront((prev) => {
        disposeFront(prev)
        return null
      })
      bodyGeo.dispose()
      artGeo.dispose()
      bodyMat.dispose()
      back.dispose()
    },
    [bodyGeo, artGeo, bodyMat, back],
  )

  useFrame(({ clock }, delta) => {
    const target = flipped ? Math.PI : 0
    // 0.12 mỗi khung hình là hằng số ngầm định 60fps — quy sang nhịp theo giây
    // để lúc máy khựng thì lá quay chậm lại chứ không quay vọt.
    group.current.rotation.y +=
      (target - group.current.rotation.y) * lerpFactor(delta, 7.7)

    // Nhịp ~24fps giờ nằm trong chính lớp sao dùng chung, nên ba lá cùng gọi
    // trong một khung hình cũng chỉ vẽ lại một lần.
    stars.update(clock.elapsedTime)
  })

  return (
    <Float speed={1.2} rotationIntensity={0.15} floatIntensity={0.4}>
      <group ref={group}>
        <mesh geometry={bodyGeo} material={bodyMat} />
        {front && (
          <mesh
            geometry={artGeo}
            material={front}
            position={[0, 0, CARD_D / 2 + 0.008]}
          />
        )}
        <mesh
          geometry={artGeo}
          material={back}
          position={[0, 0, -(CARD_D / 2 + 0.008)]}
          rotation={[0, Math.PI, 0]}
        />
        <mesh
          geometry={artGeo}
          material={stars.material}
          position={[0, 0, -(CARD_D / 2 + 0.0095)]}
          rotation={[0, Math.PI, 0]}
        />
      </group>
    </Float>
  )
}
