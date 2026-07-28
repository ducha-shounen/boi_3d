// Hình học lá bài dùng chung cho lá đơn, bộ bài xáo và lá trao ra.
// Giữ đúng tỉ lệ với TarotCard để mọi lá khớp nhau.
import * as THREE from 'three'

export const CARD_W = 2.5
export const CARD_H = 4.375
export const CARD_D = 0.023
export const CARD_R = 0.16

export function roundedRect(w: number, h: number, r: number) {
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

export function fixUV(geo: THREE.BufferGeometry) {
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

// Thân lá (khối dày bo góc) — dùng cho cạnh bài
export function makeBodyGeometry() {
  const geo = new THREE.ExtrudeGeometry(roundedRect(CARD_W, CARD_H, CARD_R), {
    depth: CARD_D,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.007,
    bevelSegments: 3,
    curveSegments: 24,
  })
  geo.center()
  return geo
}

// Mặt phẳng in hình (nhỏ hơn thân một chút) — dùng cho mặt trước/sau
export function makeFaceGeometry() {
  const geo = new THREE.ShapeGeometry(
    roundedRect(CARD_W - 0.1, CARD_H - 0.1, CARD_R * 0.82),
  )
  fixUV(geo)
  return geo
}
