import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Float } from '@react-three/drei'
import * as THREE from 'three'
import { makeFrontMaterial, makeBackMaterial, makeStarLayer } from '../lib/textures'
import { loadCardImage } from '../lib/loadCardImage'
import { heSoLerp } from '../lib/nhipDong'
import type { Card } from '../data/cards'

const W = 2.5,
  H = 4.375,
  D = 0.023,
  R = 0.16

function roundedRect(w: number, h: number, r: number) {
  const s = new THREE.Shape(),
    x0 = -w / 2,
    y0 = -h / 2
  s.moveTo(x0 + r, y0)
  s.lineTo(x0 + w - r, y0)
  s.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r)
  s.lineTo(x0 + w, y0 + h - r)
  s.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h)
  s.lineTo(x0 + r, y0 + h)
  s.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r)
  s.lineTo(x0, y0 + r)
  s.quadraticCurveTo(x0, y0, x0 + r, y0)
  return s
}

function fixUV(geo: THREE.BufferGeometry) {
  geo.computeBoundingBox()
  const b = geo.boundingBox!,
    w = b.max.x - b.min.x,
    h = b.max.y - b.min.y
  const uv = geo.attributes.uv,
    pos = geo.attributes.position
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, (pos.getX(i) - b.min.x) / w, (pos.getY(i) - b.min.y) / h)
  uv.needsUpdate = true
}

// giải phóng material mặt trước + toàn bộ texture của nó
function disposeFront(mat: THREE.MeshPhysicalMaterial | null) {
  if (!mat) return
  mat.map?.dispose()
  mat.emissiveMap?.dispose()
  mat.metalnessMap?.dispose()
  mat.roughnessMap?.dispose()
  mat.dispose()
}

export function TarotCard({ card, flipped }: { card: Card; flipped: boolean }) {
  const group = useRef<THREE.Group>(null!)

  const { bodyGeo, artGeo } = useMemo(() => {
    const bodyGeo = new THREE.ExtrudeGeometry(roundedRect(W, H, R), {
      depth: D,
      bevelEnabled: true,
      bevelThickness: 0.007,
      bevelSize: 0.007,
      bevelSegments: 3,
      curveSegments: 32,
    })
    bodyGeo.center()
    const artGeo = new THREE.ShapeGeometry(roundedRect(W - 0.1, H - 0.1, R * 0.82))
    fixUV(artGeo)
    return { bodyGeo, artGeo }
  }, [])

  const back = useMemo(() => makeBackMaterial(), [])
  const stars = useMemo(() => makeStarLayer(), [])
  const bodyMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: 0x1a1830,
        metalness: 0.35,
        roughness: 0.5,
        clearcoat: 0.3,
        clearcoatRoughness: 0.4,
        envMapIntensity: 0.6,
      }),
    [],
  )

  // material mặt trước dựng theo lá; ảnh AI nạp bất đồng bộ sẽ thay vào
  const [front, setFront] = useState<THREE.MeshPhysicalMaterial | null>(null)

  useEffect(() => {
    let alive = true
    // placeholder dựng ngay để không có khung trống
    const placeholder = makeFrontMaterial(card)
    setFront((prev) => {
      disposeFront(prev)
      return placeholder
    })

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
      (target - group.current.rotation.y) * heSoLerp(delta, 7.7)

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
            position={[0, 0, D / 2 + 0.008]}
          />
        )}
        <mesh
          geometry={artGeo}
          material={back}
          position={[0, 0, -(D / 2 + 0.008)]}
          rotation={[0, Math.PI, 0]}
        />
        <mesh
          geometry={artGeo}
          material={stars.material}
          position={[0, 0, -(D / 2 + 0.0095)]}
          rotation={[0, Math.PI, 0]}
        />
      </group>
    </Float>
  )
}
