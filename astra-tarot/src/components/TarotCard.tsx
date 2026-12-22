import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Float } from '@react-three/drei'
import * as THREE from 'three'
import { makeFrontMaterial, makeBackMaterial, makeStarLayer } from '../lib/textures'
import { loadCardImage, peekCardImage } from '../lib/loadCardImage'
import { lerpFactor } from '../lib/easing'
import { makeBodyGeometry, makeFaceGeometry, CARD_D } from '../lib/cardGeometry'
import { CARDS, type Card } from '../data/cards'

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

// Thân lá giống hệt nhau cho mọi lá: dựng một lần lúc nạp module (~33ms, 4788
// đỉnh) thay vì ba lần trong đúng khung hình trao bài. Dùng chung nên KHÔNG
// dispose, giống lớp sao.
const sharedBodyGeo = makeBodyGeometry()

// Mặt lá dựng sẵn trong lúc còn xáo (RitualPage gọi prebuildFront khi ảnh lá
// đã nạp). Dựng ngay lúc trao thì ba lá × ~25ms dồn vào một khung hình.
const prebuilt = new Map<string, THREE.MeshPhysicalMaterial>()

export function prebuildFront(card: Card) {
  if (!prebuilt.has(card.id)) prebuilt.set(card.id, makeFrontMaterial(card, peekCardImage(card.id)))
}

export function clearPrebuiltFronts() {
  prebuilt.forEach(disposeFront)
  prebuilt.clear()
}

/**
 * Đẩy texture của mặt lá dựng sẵn lên GPU, mỗi khung một tấm, trong lúc còn
 * xáo — để dồn cả 15 tấm (3 lá × 5 map 1024×1792) vào khung trao bài thì khung
 * đó đứng hình.
 */
export function UploadPrebuiltFaces() {
  const gl = useThree((s) => s.gl)
  const uploaded = useRef(new WeakSet<THREE.Texture>())
  useFrame(() => {
    for (const mat of prebuilt.values())
      for (const tex of [mat.map, mat.emissiveMap, mat.metalnessMap, mat.roughnessMap, mat.clearcoatMap])
        if (tex && !uploaded.current.has(tex)) {
          uploaded.current.add(tex)
          gl.initTexture(tex)
          return
        }
  })
  return null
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
 * Biên dịch trước 4 shader của một lá (thân, mặt trước, mặt sau, lớp sao). Đo
 * trên PRD: không làm thì 4 program biên dịch ngay lúc trao bài, đứng hình vài
 * trăm ms. Biên dịch cũng đứng hình y vậy, nên chạy khi `start` — RitualPage
 * bật lúc ô câu hỏi đang che canvas. Material giữ tới khi unmount: three huỷ
 * program khi không còn material nào dùng nó.
 */
export function PrecompileCards({ start }: { start: boolean }) {
  const { gl, scene, camera } = useThree()
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!start || done) return
    // Đợi ô câu hỏi mở xong (hiệu ứng ~0.4s) rồi mới biên dịch, cho khỏi giật nó.
    const t = setTimeout(() => setDone(true), 600)
    return () => clearTimeout(t)
  }, [start, done])
  useEffect(() => {
    if (!done) return
    const artGeo = makeFaceGeometry()
    const body = makeBodyMaterial()
    const front = makeFrontMaterial(CARDS[0])
    const back = makeBackMaterial()
    const holder = new THREE.Scene()
    for (const m of [front, back, makeStarLayer().material]) holder.add(new THREE.Mesh(artGeo, m))
    holder.add(new THREE.Mesh(sharedBodyGeo, body))
    // Khoá program gồm cả đích vẽ: có bloom thì cảnh vẽ vào target HalfFloat của
    // EffectComposer (ANGLE còn dựng biến thể theo định dạng target), tắt bloom
    // thì vẽ thẳng ra màn hình — biên dịch cả hai. compileAsync tính program
    // đồng bộ ngay trong lời gọi nên chỉ cần gắn target quanh nó.
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
    let alive = true
    const prev = gl.getRenderTarget()
    gl.setRenderTarget(rt)
    // Biên dịch xong thì vẽ thật một lần vào target: driver chỉ hoàn tất program
    // ở lần dùng đầu, đo được ~90ms nếu để dành tới lúc trao bài.
    void gl.compileAsync(holder, camera, scene).then(() => {
      if (!alive) return
      const before = gl.getRenderTarget()
      gl.setRenderTarget(rt)
      gl.render(holder, camera)
      gl.setRenderTarget(before)
    })
    gl.setRenderTarget(null)
    void gl.compileAsync(holder, camera, scene)
    gl.setRenderTarget(prev)
    // Material này không bao giờ được vẽ: thả 5 canvas 1024×1792 (~36MB) đi,
    // program không phụ thuộc nội dung ảnh.
    const tiny = Object.assign(document.createElement('canvas'), { width: 1, height: 1 })
    for (const tex of [front.map, front.emissiveMap, front.metalnessMap, front.roughnessMap, front.clearcoatMap])
      if (tex) tex.image = tiny
    // Lớp sao và bốn map của mặt sau là của chung — chỉ dispose material riêng.
    return () => {
      alive = false
      rt.dispose()
      artGeo.dispose()
      body.dispose()
      back.dispose()
      disposeFront(front)
    }
  }, [done, gl, scene, camera])
  return null
}

export function TarotCard({ card, flipped }: { card: Card; flipped: boolean }) {
  const group = useRef<THREE.Group>(null!)

  const bodyGeo = sharedBodyGeo
  const artGeo = useMemo(makeFaceGeometry, [])

  const back = useMemo(() => makeBackMaterial(), [])
  const stars = useMemo(() => makeStarLayer(), [])
  const bodyMat = useMemo(makeBodyMaterial, [])

  // material mặt trước dựng theo lá; ảnh AI nạp bất đồng bộ sẽ thay vào
  const [front, setFront] = useState<THREE.MeshPhysicalMaterial | null>(null)

  useEffect(() => {
    // Ảnh đã nạp sẵn (RitualPage nạp ngay khi /draw trả lá) thì dựng một lần có
    // ảnh luôn; chưa có thì dựng bản giữ chỗ để không có khung trống.
    const cached = peekCardImage(card.id)
    const ready = prebuilt.get(card.id)
    prebuilt.delete(card.id)
    const first = ready ?? makeFrontMaterial(card, cached)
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
      artGeo.dispose()
      bodyMat.dispose()
      back.dispose()
    },
    [artGeo, bodyMat, back],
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
