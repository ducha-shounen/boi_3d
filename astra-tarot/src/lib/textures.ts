import * as THREE from 'three'
import type { Card, PlaceholderMotif } from '../data/cards'

const TW = 1024,
  TH = 1792
type Ctx = CanvasRenderingContext2D

// tâm hoạ tiết + khung ô ảnh trung tâm (chừa chỗ cho chữ trên/dưới)
const CX = TW / 2,
  CY = TH / 2 - 10
const WIN_Y = 300,
  WIN_H = TH - 300 - WIN_Y,
  WIN_X = 140,
  WIN_W = TW - WIN_X * 2

const NEBULA: [number, number, number, string][] = [
  [TW * 0.3, TH * 0.3, 560, 'rgba(120,80,210,'],
  [TW * 0.74, TH * 0.66, 600, 'rgba(40,140,175,'],
  [TW * 0.56, TH * 0.13, 430, 'rgba(180,70,150,'],
]

const canvas = (w = TW, h = TH) =>
  Object.assign(document.createElement('canvas'), { width: w, height: h })

function fillSpace(x: Ctx) {
  const g = x.createLinearGradient(0, 0, 0, TH)
  g.addColorStop(0, '#0a0a1e')
  g.addColorStop(0.5, '#130f30')
  g.addColorStop(1, '#070512')
  x.fillStyle = g
  x.fillRect(0, 0, TW, TH)
  for (const [nx, ny, nr, c] of NEBULA) {
    const rg = x.createRadialGradient(nx, ny, 0, nx, ny, nr)
    rg.addColorStop(0, c + '0.32)')
    rg.addColorStop(1, c + '0)')
    x.fillStyle = rg
    x.fillRect(0, 0, TW, TH)
  }
}

// nền tự phát sáng: giữ màu vũ trụ huyền bí kể cả khi thiếu đèn chiếu
function fillSpaceEmissive(x: Ctx) {
  x.fillStyle = '#050510'
  x.fillRect(0, 0, TW, TH)
  for (const [nx, ny, nr, c] of NEBULA) {
    const rg = x.createRadialGradient(nx, ny, 0, nx, ny, nr * 1.05)
    rg.addColorStop(0, c + '0.40)')
    rg.addColorStop(0.6, c + '0.12)')
    rg.addColorStop(1, c + '0)')
    x.fillStyle = rg
    x.fillRect(0, 0, TW, TH)
  }
}

function sparkle(x: Ctx, cx: number, cy: number, s: number) {
  x.beginPath()
  x.moveTo(cx, cy - s)
  x.quadraticCurveTo(cx, cy, cx + s, cy)
  x.quadraticCurveTo(cx, cy, cx, cy + s)
  x.quadraticCurveTo(cx, cy, cx - s, cy)
  x.quadraticCurveTo(cx, cy, cx, cy - s)
  x.closePath()
  x.fill()
}

function spaced(
  x: Ctx,
  str: string,
  cx: number,
  y: number,
  font: string,
  sp: number,
  color: string | CanvasGradient,
) {
  x.save()
  x.font = font
  x.fillStyle = color
  x.textAlign = 'left'
  let w = 0
  for (const ch of str) w += x.measureText(ch).width + sp
  w -= sp
  let px = cx - w / 2
  for (const ch of str) {
    x.fillText(ch, px, y)
    px += x.measureText(ch).width + sp
  }
  x.restore()
}

function tex(c: HTMLCanvasElement, srgb: boolean) {
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

function goldGrad(x: Ctx) {
  const g = x.createLinearGradient(0, 0, TW, TH)
  g.addColorStop(0, '#caa657')
  g.addColorStop(0.5, '#f2dfa0')
  g.addColorStop(1, '#bd9445')
  return g
}

function ring(x: Ctx, cx: number, cy: number, r: number, w: number) {
  x.lineWidth = w
  x.beginPath()
  x.arc(cx, cy, r, 0, Math.PI * 2)
  x.stroke()
}

function polygon(x: Ctx, cx: number, cy: number, r: number, n: number, rot: number) {
  x.beginPath()
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2
    const px = cx + Math.cos(a) * r,
      py = cy + Math.sin(a) * r
    i ? x.lineTo(px, py) : x.moveTo(px, py)
  }
  x.closePath()
  x.stroke()
}

// sao {n/step}: nối mỗi đỉnh cách nhau `step` bước
function starPolygon(
  x: Ctx,
  cx: number,
  cy: number,
  r: number,
  n: number,
  step: number,
) {
  x.beginPath()
  for (let i = 0; i <= n; i++) {
    const a = ((i * step) / n) * Math.PI * 2 - Math.PI / 2
    const px = cx + Math.cos(a) * r,
      py = cy + Math.sin(a) * r
    i ? x.lineTo(px, py) : x.moveTo(px, py)
  }
  x.stroke()
}

// sao nhiều cánh vẽ đặc (dùng cho tia mặt trời / sao lớn)
function spikeStar(
  x: Ctx,
  cx: number,
  cy: number,
  ro: number,
  ri: number,
  spikes: number,
) {
  x.beginPath()
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 ? ri : ro,
      ang = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2
    const px = cx + Math.cos(ang) * r,
      py = cy + Math.sin(ang) * r
    i ? x.lineTo(px, py) : x.moveTo(px, py)
  }
  x.closePath()
}

/* ─── MẶT SAU: lớp sao động (trong suốt, vẽ lại mỗi khung) ─────────────── */

const SW = 512,
  SH = 896
type Star = {
  x: number
  y: number
  r: number
  a: number
  ph: number
  sp: number
  dx: number
  dy: number
}

const STARS: Star[] = []
;(() => {
  let s = 20250716
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff), s / 0x7fffffff)
  for (let i = 0; i < 220; i++)
    STARS.push({
      x: rnd() * SW,
      y: rnd() * SH,
      r: rnd() * 1.5 + 0.35,
      a: rnd() * 0.6 + 0.18,
      ph: rnd() * Math.PI * 2,
      sp: rnd() * 0.9 + 0.25,
      dx: (rnd() - 0.5) * 9,
      dy: (rnd() - 0.5) * 7,
    })
})()

// Lớp sao KHÔNG phụ thuộc lá nào — mọi lá đều dùng đúng một tấm. Trước đây mỗi
// <TarotCard> tự dựng một bản riêng, nên lúc trải ba lá là ba canvas 512×896
// cùng vẽ lại và cùng đẩy lên GPU 24 lần mỗi giây (~130 MB/s) hoàn toàn vô ích.
// Giữ một bản dùng chung; nó sống suốt vòng đời trang nên không dispose.
let _lopSao: { material: THREE.MeshBasicMaterial; update: (t: number) => void } | null = null

export function makeStarLayer() {
  if (_lopSao) return _lopSao
  _lopSao = dungLopSao()
  return _lopSao
}

// Nhịp vẽ lại nằm ở ĐÂY chứ không ở phía người gọi: nhiều lá cùng gọi update()
// trong một khung hình thì chỉ lần đầu tốn công, các lần sau rơi vào cửa sổ và
// trở thành lệnh rỗng.
const NHIP_SAO = 1 / 24

function dungLopSao() {
  const c = canvas(SW, SH),
    x = c.getContext('2d')!
  const texture = tex(c, true)
  let lanCuoi = -Infinity

  const update = (t: number) => {
    if (t - lanCuoi < NHIP_SAO) return
    lanCuoi = t
    x.clearRect(0, 0, SW, SH)
    for (const s of STARS) {
      const tw = 0.55 + 0.45 * Math.sin(t * s.sp + s.ph)
      const a = s.a * tw
      const px = s.x + Math.sin(t * 0.06 + s.ph) * s.dx
      const py = s.y + Math.cos(t * 0.045 + s.ph) * s.dy
      const r = s.r * (0.85 + 0.3 * tw)
      if (s.r > 1.15) {
        const g = x.createRadialGradient(px, py, 0, px, py, r * 4.5)
        g.addColorStop(0, `rgba(255,255,255,${a})`)
        g.addColorStop(0.4, `rgba(200,210,255,${a * 0.28})`)
        g.addColorStop(1, 'rgba(140,160,255,0)')
        x.fillStyle = g
        x.beginPath()
        x.arc(px, py, r * 4.5, 0, Math.PI * 2)
        x.fill()
      }
      x.beginPath()
      x.arc(px, py, r, 0, Math.PI * 2)
      x.fillStyle = `rgba(255,255,255,${Math.min(1, a + 0.2)})`
      x.fill()
    }
    texture.needsUpdate = true
  }
  update(0)

  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })
  return { material, update }
}

/* ─── MẶT SAU: ma pháp trận ───────────────────────────────────────────── */

const GLYPHS = '☉☽☿♀♂♃♄♅♆⛢♈♉♊♋♌♍'

function drawMagicCircle(x: Ctx, color: string | CanvasGradient, faint: boolean) {
  const cx = TW / 2,
    cy = TH / 2,
    Rout = 400
  x.save()
  x.strokeStyle = color
  x.fillStyle = color
  x.lineJoin = 'round'
  x.lineCap = 'round'

  ring(x, cx, cy, Rout, 3)
  ring(x, cx, cy, Rout - 7, 1.1)

  const Rmed = Rout - 40
  x.lineWidth = 1.4
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    const mx = cx + Math.cos(a) * Rmed,
      my = cy + Math.sin(a) * Rmed
    x.beginPath()
    x.arc(mx, my, 26, 0, Math.PI * 2)
    x.stroke()
    x.beginPath()
    x.arc(mx, my, 8, 0, Math.PI * 2)
    x.fill()
  }
  ring(x, cx, cy, Rout - 74, 1.4)

  x.save()
  x.font = '30px Georgia, serif'
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.globalAlpha = faint ? 0.55 : 0.92
  const Rg = Rout - 108
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 - Math.PI / 2
    x.save()
    x.translate(cx + Math.cos(a) * Rg, cy + Math.sin(a) * Rg)
    x.rotate(a + Math.PI / 2)
    x.fillText(GLYPHS[i % GLYPHS.length], 0, 0)
    x.restore()
  }
  x.restore()
  ring(x, cx, cy, Rout - 140, 1)

  const Rstar = 236
  x.lineWidth = 1.7
  starPolygon(x, cx, cy, Rstar, 9, 4)
  x.lineWidth = 1
  x.globalAlpha = faint ? 0.6 : 0.85
  starPolygon(x, cx, cy, Rstar, 9, 2)
  x.globalAlpha = 1
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 - Math.PI / 2
    const px = cx + Math.cos(a) * Rstar,
      py = cy + Math.sin(a) * Rstar
    x.beginPath()
    x.arc(px, py, 11, 0, Math.PI * 2)
    x.stroke()
    x.beginPath()
    x.arc(px, py, 4, 0, Math.PI * 2)
    x.fill()
  }

  x.lineWidth = 1.3
  polygon(x, cx, cy, Rstar * 0.62, 3, -Math.PI / 2)
  polygon(x, cx, cy, Rstar * 0.62, 3, Math.PI / 2)

  ring(x, cx, cy, 96, 1.4)
  x.lineWidth = 1.2
  starPolygon(x, cx, cy, 88, 5, 2)
  x.beginPath()
  x.arc(cx, cy, 20, 0, Math.PI * 2)
  x.fill()
  x.lineWidth = 1.4
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    x.beginPath()
    x.moveTo(cx + Math.cos(a) * 27, cy + Math.sin(a) * 27)
    x.lineTo(cx + Math.cos(a) * 40, cy + Math.sin(a) * 40)
    x.stroke()
  }

  x.lineWidth = 2.5
  x.strokeRect(70, 70, TW - 140, TH - 140)
  x.lineWidth = 1
  x.strokeRect(88, 88, TW - 176, TH - 176)
  for (const [px, py] of [
    [88, 88],
    [TW - 88, 88],
    [88, TH - 88],
    [TW - 88, TH - 88],
  ])
    sparkle(x, px, py, 11)
  x.restore()
}

// Ma pháp trận ở mặt sau cũng giống hệt nhau ở cả 78 lá → bốn map chỉ vẽ MỘT
// lần cho cả phiên. Bốn canvas 1024×1792 với đủ vòng tròn, ký tự và tia sáng là
// phần đắt nhất của việc mount một lá; trước đây mỗi lá trả giá đó một lần.
let _mapMatSau: {
  color: THREE.Texture
  em: THREE.Texture
  me: THREE.Texture
  ro: THREE.Texture
} | null = null

function layMapMatSau() {
  if (_mapMatSau) return _mapMatSau

  const color = canvas(),
    cx = color.getContext('2d')!
  fillSpace(cx)
  drawMagicCircle(cx, goldGrad(cx), false)

  const em = canvas(),
    ex = em.getContext('2d')!
  fillSpaceEmissive(ex)
  drawMagicCircle(ex, 'rgba(200,168,86,0.6)', true)

  const me = canvas(),
    mx = me.getContext('2d')!
  mx.fillStyle = '#000'
  mx.fillRect(0, 0, TW, TH)
  drawMagicCircle(mx, '#fff', false)

  const ro = canvas(),
    rx = ro.getContext('2d')!
  rx.fillStyle = '#c4c4c4'
  rx.fillRect(0, 0, TW, TH)
  drawMagicCircle(rx, '#333', false)

  _mapMatSau = {
    color: tex(color, true),
    em: tex(em, true),
    me: tex(me, false),
    ro: tex(ro, false),
  }
  return _mapMatSau
}

/** Material mặt sau.
 *
 * Vẫn trả về một material RIÊNG mỗi lần gọi — ShuffleDeck chỉnh
 * `transparent`/`opacity` của nó theo hiệu ứng lùi bộ bài, mà ba lá đã trao thì
 * phải giữ nguyên độ đục.
 *
 * NHƯNG bốn map bên trong là của chung: người gọi được phép `.dispose()` chính
 * material, TUYỆT ĐỐI không dispose `map`/`emissiveMap`/`metalnessMap`/
 * `roughnessMap` — làm thế là kéo sập mặt sau của mọi lá còn lại.
 */
export function makeBackMaterial() {
  const m = layMapMatSau()
  return new THREE.MeshPhysicalMaterial({
    map: m.color,
    emissive: 0xffffff,
    emissiveMap: m.em,
    emissiveIntensity: 0.8,
    metalnessMap: m.me,
    roughnessMap: m.ro,
    metalness: 1,
    roughness: 1,
    clearcoat: 0.35,
    clearcoatRoughness: 0.4,
    envMapIntensity: 0.5,
  })
}

/* ─── MẶT TRƯỚC: viền cuộn thiên văn (khung cố định mọi lá) ────────────── */

function medallion(x: Ctx, cx: number, cy: number, r: number) {
  ring(x, cx, cy, r, 1.4)
  ring(x, cx, cy, r * 0.72, 0.8)
  x.lineWidth = 1
  polygon(x, cx, cy, r * 0.72, 3, -Math.PI / 2)
  polygon(x, cx, cy, r * 0.72, 3, Math.PI / 2)
}

function crescent(x: Ctx, cx: number, cy: number, r: number) {
  x.beginPath()
  x.arc(cx, cy, r, Math.PI * 0.36, Math.PI * 1.64)
  x.stroke()
  x.beginPath()
  x.arc(cx + r * 0.5, cy, r, Math.PI * 0.46, Math.PI * 1.54)
  x.stroke()
}

function constellationLine(x: Ctx, pts: [number, number][], dot = 2.6) {
  x.save()
  x.lineWidth = 0.7
  x.globalAlpha = 0.75
  x.beginPath()
  pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py)))
  x.stroke()
  x.globalAlpha = 1
  for (const [px, py] of pts) {
    x.beginPath()
    x.arc(px, py, dot, 0, Math.PI * 2)
    x.fill()
  }
  x.restore()
}

function cometStroke(x: Ctx, cx: number, cy: number, ang: number, len: number) {
  x.save()
  x.translate(cx, cy)
  x.rotate(ang)
  x.lineCap = 'round'
  for (let i = 0; i < 3; i++) {
    x.globalAlpha = 0.5 - i * 0.14
    x.lineWidth = 2.4 - i * 0.6
    x.beginPath()
    x.moveTo(0, 0)
    x.lineTo(-len * (0.5 + i * 0.25), i * 4 - 4)
    x.stroke()
  }
  x.globalAlpha = 1
  x.beginPath()
  x.arc(0, 0, 5, 0, Math.PI * 2)
  x.fill()
  x.restore()
}

function cornerScroll(x: Ctx) {
  x.lineWidth = 1.5
  x.beginPath()
  x.moveTo(210, 20)
  x.quadraticCurveTo(96, 20, 66, 58)
  x.quadraticCurveTo(44, 86, 70, 100)
  x.quadraticCurveTo(92, 110, 84, 82)
  x.stroke()
  x.beginPath()
  x.moveTo(20, 210)
  x.quadraticCurveTo(20, 96, 58, 66)
  x.quadraticCurveTo(86, 44, 100, 70)
  x.quadraticCurveTo(110, 92, 82, 84)
  x.stroke()
  sparkle(x, 150, 30, 6)
  sparkle(x, 30, 150, 6)
}

function centerScroll(x: Ctx, span: number) {
  for (const s of [1, -1]) {
    x.beginPath()
    x.moveTo(0, 0)
    x.quadraticCurveTo(s * span * 0.4, -14, s * span * 0.7, 4)
    x.quadraticCurveTo(s * span * 0.9, 18, s * span * 0.78, -6)
    x.stroke()
  }
}

function drawFrontDeco(x: Ctx, color: string | CanvasGradient) {
  const m = 92
  x.save()
  x.strokeStyle = color
  x.fillStyle = color
  x.lineJoin = 'round'
  x.lineCap = 'round'

  x.lineWidth = 1.6
  x.strokeRect(m, m, TW - m * 2, TH - m * 2)
  x.globalAlpha = 0.45
  x.lineWidth = 0.7
  x.strokeRect(m + 16, m + 16, TW - m * 2 - 32, TH - m * 2 - 32)
  x.globalAlpha = 1

  const corners: [number, number, number, number][] = [
    [m, m, 1, 1],
    [TW - m, m, -1, 1],
    [TW - m, TH - m, -1, -1],
    [m, TH - m, 1, -1],
  ]
  for (const [ox, oy, sx, sy] of corners) {
    x.save()
    x.translate(ox, oy)
    x.scale(sx, sy)
    cornerScroll(x)
    x.restore()
    medallion(x, ox + sx * 6, oy + sy * 6, 26)
  }

  for (const cy of [m, TH - m]) {
    x.save()
    x.translate(TW / 2, cy)
    x.lineWidth = 1.6
    centerScroll(x, 150)
    x.restore()
    x.save()
    x.lineWidth = 1.8
    crescent(x, TW / 2, cy, 16)
    x.restore()
  }

  x.lineWidth = 1.5
  constellationLine(x, [
    [m + 6, 470],
    [m + 34, 520],
    [m + 18, 585],
    [m + 48, 640],
  ])
  constellationLine(x, [
    [TW - m - 10, 1150],
    [TW - m - 40, 1205],
    [TW - m - 20, 1270],
  ])
  cometStroke(x, m + 40, 300, -0.5, 90)
  cometStroke(x, TW - m - 40, TH - 320, Math.PI - 0.5, 80)
  for (const [px, py, s] of [
    [m + 20, 900, 7],
    [TW - m - 22, 720, 6],
    [m + 26, 1400, 6],
    [TW - m - 30, 1520, 7],
    [TW / 2 - 200, m + 60, 5],
    [TW / 2 + 200, TH - m - 60, 5],
  ] as [number, number, number][])
    sparkle(x, px, py, s)

  x.restore()
}

/* ─── HOẠ TIẾT THIÊN THỂ (placeholder khi chưa có ảnh AI) ──────────────── */

// phần thân phát sáng, KHÔNG kim loại (vẽ trên lớp màu + emissive)
function drawMotifBody(x: Ctx, motif: PlaceholderMotif, mode: 'color' | 'emissive') {
  const emis = mode === 'emissive'
  x.save()

  const disc = (
    r: number,
    stops: [number, string, string][], // [pos, colorHex, emissiveRGBA]
    cx = CX,
    cy = CY,
  ) => {
    const rg = x.createRadialGradient(cx, cy, 2, cx, cy, r)
    for (const [p, col, em] of stops) rg.addColorStop(p, emis ? em : col)
    x.fillStyle = rg
    x.beginPath()
    x.arc(cx, cy, r, 0, Math.PI * 2)
    x.fill()
  }

  switch (motif) {
    case 'moon': {
      const rg = x.createRadialGradient(CX - 70, CY - 70, 20, CX, CY, 230)
      if (emis) {
        rg.addColorStop(0, 'rgba(235,232,255,0.95)')
        rg.addColorStop(0.7, 'rgba(150,150,225,0.22)')
        rg.addColorStop(1, 'rgba(0,0,0,0)')
      } else {
        rg.addColorStop(0, '#f3efe0')
        rg.addColorStop(0.72, '#ccc7e2')
        rg.addColorStop(1, 'rgba(120,120,160,0)')
      }
      x.fillStyle = rg
      x.beginPath()
      x.arc(CX, CY, 230, 0, Math.PI * 2)
      x.fill()
      x.save()
      x.beginPath()
      x.arc(CX, CY, 230, 0, Math.PI * 2)
      x.clip()
      if (emis) {
        x.globalCompositeOperation = 'destination-out'
        x.fillStyle = '#000'
      } else x.fillStyle = '#0c0a1e'
      x.beginPath()
      x.arc(CX + 140, CY - 24, 222, 0, Math.PI * 2)
      x.fill()
      x.restore()
      break
    }
    case 'sun':
      disc(290, [
        [0, '#fff6e2', 'rgba(255,250,235,1)'],
        [0.4, 'rgba(240,200,120,0.42)', 'rgba(255,215,150,0.32)'],
        [1, 'rgba(240,200,120,0)', 'rgba(0,0,0,0)'],
      ])
      break
    case 'star':
      disc(280, [
        [0, '#f2f4ff', 'rgba(245,248,255,1)'],
        [0.35, 'rgba(150,180,255,0.4)', 'rgba(150,190,255,0.34)'],
        [1, 'rgba(120,150,255,0)', 'rgba(0,0,0,0)'],
      ])
      break
    case 'planet':
      disc(200, [
        [0, '#8fb6e6', 'rgba(150,190,240,0.7)'],
        [0.55, '#40507e', 'rgba(70,90,150,0.28)'],
        [0.92, '#171a33', 'rgba(20,26,60,0.1)'],
        [1, 'rgba(10,10,25,0)', 'rgba(0,0,0,0)'],
      ])
      break
    case 'ringed':
      disc(180, [
        [0, '#e6c98f', 'rgba(240,210,150,0.7)'],
        [0.55, '#9a7a45', 'rgba(150,110,60,0.26)'],
        [0.94, '#241a10', 'rgba(30,22,12,0.08)'],
        [1, 'rgba(10,10,25,0)', 'rgba(0,0,0,0)'],
      ])
      break
    case 'comet':
      disc(150, [
        [0, '#eef4ff', 'rgba(240,246,255,1)'],
        [0.4, 'rgba(150,200,255,0.4)', 'rgba(150,200,255,0.34)'],
        [1, 'rgba(120,170,255,0)', 'rgba(0,0,0,0)'],
      ], CX + 70, CY - 60)
      break
    case 'galaxy':
    case 'nebula': {
      const blobs: [number, number, number, string, string][] =
        motif === 'galaxy'
          ? [
              [CX, CY, 300, 'rgba(150,120,240,', 'rgba(150,120,240,'],
              [CX - 40, CY + 20, 200, 'rgba(90,180,220,', 'rgba(90,180,220,'],
            ]
          : [
              [CX - 60, CY - 40, 240, 'rgba(180,90,170,', 'rgba(180,90,170,'],
              [CX + 70, CY + 60, 240, 'rgba(80,150,210,', 'rgba(80,150,210,'],
              [CX, CY, 180, 'rgba(210,160,110,', 'rgba(210,160,110,'],
            ]
      for (const [bx, by, br, col, em] of blobs) {
        const rg = x.createRadialGradient(bx, by, 4, bx, by, br)
        rg.addColorStop(0, (emis ? em : col) + (emis ? '0.5)' : '0.5)'))
        rg.addColorStop(0.5, (emis ? em : col) + (emis ? '0.18)' : '0.24)'))
        rg.addColorStop(1, (emis ? em : col) + '0)')
        x.fillStyle = rg
        x.beginPath()
        x.arc(bx, by, br, 0, Math.PI * 2)
        x.fill()
      }
      break
    }
    case 'eclipse': {
      // vành sáng nhật thực quanh đĩa tối
      const rg = x.createRadialGradient(CX, CY, 150, CX, CY, 250)
      rg.addColorStop(0, emis ? 'rgba(255,240,210,0)' : 'rgba(255,240,210,0)')
      rg.addColorStop(0.62, emis ? 'rgba(255,235,190,0.85)' : 'rgba(255,235,190,0.7)')
      rg.addColorStop(0.72, emis ? 'rgba(255,180,120,0.4)' : 'rgba(255,180,120,0.35)')
      rg.addColorStop(1, 'rgba(255,160,90,0)')
      x.fillStyle = rg
      x.beginPath()
      x.arc(CX, CY, 250, 0, Math.PI * 2)
      x.fill()
      x.fillStyle = emis ? '#000' : '#08060f'
      x.beginPath()
      x.arc(CX, CY, 150, 0, Math.PI * 2)
      x.fill()
      break
    }
    case 'blackhole': {
      const rg = x.createRadialGradient(CX, CY, 120, CX, CY, 260)
      rg.addColorStop(0, 'rgba(255,180,120,0)')
      rg.addColorStop(0.55, emis ? 'rgba(255,170,110,0.75)' : 'rgba(255,170,110,0.6)')
      rg.addColorStop(0.7, emis ? 'rgba(200,120,255,0.35)' : 'rgba(200,120,255,0.3)')
      rg.addColorStop(1, 'rgba(120,80,220,0)')
      x.save()
      x.translate(CX, CY)
      x.scale(1, 0.42)
      x.fillStyle = rg
      x.beginPath()
      x.arc(0, 0, 260, 0, Math.PI * 2)
      x.fill()
      x.restore()
      x.fillStyle = emis ? '#000' : '#050308'
      x.beginPath()
      x.arc(CX, CY, 118, 0, Math.PI * 2)
      x.fill()
      break
    }
    case 'constellation':
      // các node sáng nhỏ, thân sáng nhẹ ở giữa
      disc(150, [
        [0, 'rgba(120,150,230,0.25)', 'rgba(120,150,230,0.28)'],
        [1, 'rgba(120,150,230,0)', 'rgba(0,0,0,0)'],
      ])
      break
  }
  x.restore()
}

// điểm neo chòm sao (dùng chung cho motif constellation)
const CONST_PTS: [number, number][] = [
  [CX - 150, CY - 170],
  [CX - 40, CY - 90],
  [CX + 90, CY - 150],
  [CX + 30, CY + 10],
  [CX + 150, CY + 110],
  [CX - 60, CY + 90],
  [CX - 170, CY + 190],
]

// phần nét foil vàng của hoạ tiết trung tâm (vẽ trên cả 4 map)
function drawMotifLine(x: Ctx, motif: PlaceholderMotif) {
  switch (motif) {
    case 'moon':
      x.lineWidth = 2.3
      x.beginPath()
      x.ellipse(CX, CY, 320, 292, -0.3, 0, Math.PI * 2)
      x.stroke()
      {
        const a = -0.9
        x.beginPath()
        x.arc(CX + Math.cos(a) * 320, CY + Math.sin(a) * 292, 9, 0, Math.PI * 2)
        x.fill()
      }
      break
    case 'sun':
      x.lineWidth = 2.3
      spikeStar(x, CX, CY, 250, 150, 12)
      x.stroke()
      ring(x, CX, CY, 120, 2)
      break
    case 'star':
      x.lineWidth = 2.3
      spikeStar(x, CX, CY, 250, 64, 8)
      x.stroke()
      for (const [dx, dy, s] of [
        [-250, -260, 12],
        [260, 230, 11],
        [-260, 210, 9],
      ])
        sparkle(x, CX + dx, CY + dy, s as number)
      break
    case 'planet':
      x.lineWidth = 2.2
      ring(x, CX, CY, 200, 2.2)
      x.lineWidth = 1.2
      for (const yo of [-70, 0, 70]) {
        x.beginPath()
        x.ellipse(CX, CY + yo, 200 * Math.cos(Math.asin(yo / 200)), 26, 0, 0, Math.PI * 2)
        x.stroke()
      }
      break
    case 'ringed':
      x.lineWidth = 2.2
      ring(x, CX, CY, 180, 2.2)
      x.lineWidth = 2.4
      for (const rr of [1, 1.35, 1.7])
        for (const front of [true]) {
          void front
          x.beginPath()
          x.ellipse(CX, CY, 180 * rr, 44 * rr * 0.6, -0.32, 0, Math.PI * 2)
          x.stroke()
        }
      break
    case 'comet': {
      const hx = CX + 70,
        hy = CY - 60
      ring(x, hx, hy, 40, 2.4)
      x.lineCap = 'round'
      for (let i = 0; i < 4; i++) {
        x.lineWidth = 3.4 - i * 0.7
        x.beginPath()
        x.moveTo(hx, hy)
        x.lineTo(hx - 240 - i * 30, hy + 200 + i * 22)
        x.stroke()
      }
      break
    }
    case 'galaxy':
      x.lineWidth = 2
      for (let arm = 0; arm < 2; arm++) {
        x.beginPath()
        for (let t = 0; t < 90; t++) {
          const ang = t * 0.12 + arm * Math.PI
          const r = 18 + t * 3.1
          const px = CX + Math.cos(ang) * r,
            py = CY + Math.sin(ang) * r * 0.72
          t ? x.lineTo(px, py) : x.moveTo(px, py)
        }
        x.stroke()
      }
      ring(x, CX, CY, 26, 2)
      break
    case 'nebula':
      x.lineWidth = 1.6
      for (const off of [-1, 1]) {
        x.beginPath()
        for (let t = 0; t <= 60; t++) {
          const px = CX - 220 + (t / 60) * 440
          const py = CY + off * Math.sin((t / 60) * Math.PI * 2) * 120
          t ? x.lineTo(px, py) : x.moveTo(px, py)
        }
        x.stroke()
      }
      for (const [dx, dy, s] of [
        [-120, -80, 10],
        [140, 90, 9],
        [0, -160, 8],
        [40, 150, 8],
      ])
        sparkle(x, CX + (dx as number), CY + (dy as number), s as number)
      break
    case 'eclipse':
      x.lineWidth = 2.4
      ring(x, CX, CY, 150, 2.4)
      x.lineWidth = 1.6
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2
        x.beginPath()
        x.moveTo(CX + Math.cos(a) * 158, CY + Math.sin(a) * 158)
        x.lineTo(CX + Math.cos(a) * (188 + (i % 2 ? 22 : 0)), CY + Math.sin(a) * (188 + (i % 2 ? 22 : 0)))
        x.stroke()
      }
      break
    case 'blackhole':
      x.lineWidth = 2.2
      x.save()
      x.translate(CX, CY)
      x.scale(1, 0.42)
      for (const rr of [180, 220, 258]) ring(x, 0, 0, rr, 2)
      x.restore()
      x.lineWidth = 2
      ring(x, CX, CY, 118, 2)
      break
    case 'constellation':
      x.lineWidth = 2
      x.save()
      x.lineCap = 'round'
      x.beginPath()
      CONST_PTS.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py)))
      x.stroke()
      x.restore()
      for (const [px, py] of CONST_PTS) {
        x.beginPath()
        x.arc(px, py, 7, 0, Math.PI * 2)
        x.fill()
        sparkle(x, px, py, 12)
      }
      break
  }
}

/* ─── ẢNH AI TRUNG TÂM ─────────────────────────────────────────────────── */

// độ rộng dải feather quanh ô ảnh (px trên texture 1024×1792)
const FEATHER = 150

// mặt nạ alpha dùng chung: bo góc + blur mép + vignette elip theo tỉ lệ ô ảnh
let maskCache: HTMLCanvasElement | null = null
function imageMask() {
  if (maskCache) return maskCache
  const m = canvas(TW, TH),
    mx = m.getContext('2d')!

  // hình nền mặt nạ thụt vào trong ô rồi blur → mép tan dần, không còn cạnh thẳng
  mx.filter = `blur(${FEATHER * 0.42}px)`
  mx.fillStyle = '#fff'
  mx.beginPath()
  mx.roundRect(
    WIN_X + FEATHER * 0.6,
    WIN_Y + FEATHER * 0.6,
    WIN_W - FEATHER * 1.2,
    WIN_H - FEATHER * 1.2,
    140,
  )
  mx.fill()
  mx.filter = 'none'

  // vignette elip: bám đúng tỉ lệ ô ảnh nên 4 góc tắt hẳn trước khi chạm viền
  mx.globalCompositeOperation = 'destination-in'
  mx.save()
  mx.translate(CX, WIN_Y + WIN_H / 2)
  mx.scale(1, WIN_H / WIN_W)
  const vg = mx.createRadialGradient(0, 0, WIN_W * 0.2, 0, 0, WIN_W * 0.56)
  vg.addColorStop(0, 'rgba(0,0,0,1)')
  vg.addColorStop(0.68, 'rgba(0,0,0,0.9)')
  vg.addColorStop(1, 'rgba(0,0,0,0)')
  mx.fillStyle = vg
  mx.fillRect(-TW, -TH, TW * 2, TH * 2)
  mx.restore()

  maskCache = m
  return m
}

// tấm màu phẳng cắt theo mặt nạ ô ảnh — dùng để chỉnh roughness/clearcoat riêng vùng ảnh
function maskedFill(color: string) {
  const c = canvas(TW, TH),
    mx = c.getContext('2d')!
  mx.fillStyle = color
  mx.fillRect(0, 0, TW, TH)
  mx.globalCompositeOperation = 'destination-in'
  mx.drawImage(imageMask(), 0, 0)
  return c
}

// ghép ảnh vào ô trung tâm, feather mềm để tan vào nền vũ trụ
function drawCentralImage(
  x: Ctx,
  img: HTMLImageElement,
  mode: 'color' | 'emissive',
) {
  const scale = Math.max(WIN_W / img.width, WIN_H / img.height)
  const dw = img.width * scale,
    dh = img.height * scale
  const dx = CX - dw / 2,
    dy = WIN_Y + WIN_H / 2 - dh / 2

  const tmp = canvas(TW, TH)
  const tx = tmp.getContext('2d')!
  tx.drawImage(img, dx, dy, dw, dh)

  if (mode === 'emissive') {
    // nhân ảnh với chính nó: vùng tối chìm hẳn, vùng sáng (tinh vân, sao, viền áo)
    // gần như giữ nguyên → chỉ những gì đáng phát sáng mới phát sáng
    tx.globalCompositeOperation = 'multiply'
    tx.drawImage(img, dx, dy, dw, dh)
    // kéo lại một phần độ sáng đã mất do bình phương
    tx.globalCompositeOperation = 'lighter'
    tx.globalAlpha = 0.42
    tx.drawImage(img, dx, dy, dw, dh)
    tx.globalAlpha = 1
  }

  tx.globalCompositeOperation = 'destination-in'
  tx.drawImage(imageMask(), 0, 0)

  x.save()
  // 1) quầng sáng loang: bản mờ phóng to, cộng sáng → màu ảnh rỉ ra nền vũ trụ
  x.globalCompositeOperation = 'lighter'
  x.globalAlpha = mode === 'emissive' ? 0.35 : 0.3
  x.filter = 'blur(56px)'
  const s = 1.05,
    px = CX,
    py = WIN_Y + WIN_H / 2
  x.drawImage(tmp, px - px * s, py - py * s, TW * s, TH * s)
  x.filter = 'none'

  // 2) ảnh chính. Ở emissive dùng 'lighter' để cộng vào nền tinh vân tự phát sáng,
  //    thay vì đè lên (đè lên sẽ làm tối phần nền và ảnh trông chết như cũ)
  x.globalCompositeOperation = mode === 'emissive' ? 'lighter' : 'source-over'
  x.globalAlpha = mode === 'emissive' ? 0.9 : 0.94
  x.drawImage(tmp, 0, 0)
  x.restore()
}

/* ─── LẮP RÁP MẶT TRƯỚC ────────────────────────────────────────────────── */

function drawFrontText(x: Ctx, card: Card, color: string | CanvasGradient) {
  spaced(x, card.name.toUpperCase(), CX, 250, '500 58px Georgia, serif', 10, color)
  spaced(x, card.numeral, CX, TH - 258, '500 40px Georgia, serif', 8, color)
  spaced(x, card.subtitle, CX, TH - 210, '400 20px Georgia, serif', 4, color)
}

export function makeFrontMaterial(card: Card, image?: HTMLImageElement | null) {
  const motif = card.motif
  const gold = (x: Ctx) => {
    x.strokeStyle = goldGrad(x)
    x.fillStyle = goldGrad(x)
    x.lineJoin = 'round'
    x.lineCap = 'round'
  }

  // 1) MÀU
  const color = canvas(),
    cx = color.getContext('2d')!
  fillSpace(cx)
  if (image) drawCentralImage(cx, image, 'color')
  else drawMotifBody(cx, motif, 'color')
  cx.save()
  gold(cx)
  drawFrontDeco(cx, goldGrad(cx))
  if (!image) drawMotifLine(cx, motif)
  drawFrontText(cx, card, goldGrad(cx))
  cx.restore()

  // 2) EMISSIVE
  const em = canvas(),
    ex = em.getContext('2d')!
  fillSpaceEmissive(ex)
  if (image) drawCentralImage(ex, image, 'emissive')
  else drawMotifBody(ex, motif, 'emissive')
  ex.save()
  ex.strokeStyle = '#6a5a2a'
  ex.fillStyle = '#6a5a2a'
  ex.lineJoin = 'round'
  ex.lineCap = 'round'
  drawFrontDeco(ex, '#6a5a2a')
  if (!image) drawMotifLine(ex, motif)
  drawFrontText(ex, card, '#6a5a2a')
  ex.restore()

  // 3) METALNESS (chỉ foil kim loại; vùng ảnh/nền = 0)
  const me = canvas(),
    mx = me.getContext('2d')!
  mx.fillStyle = '#000'
  mx.fillRect(0, 0, TW, TH)
  mx.save()
  mx.strokeStyle = '#fff'
  mx.fillStyle = '#fff'
  mx.lineJoin = 'round'
  mx.lineCap = 'round'
  drawFrontDeco(mx, '#fff')
  if (!image) drawMotifLine(mx, motif)
  drawFrontText(mx, card, '#fff')
  mx.restore()

  // 4) ROUGHNESS
  const ro = canvas(),
    rx = ro.getContext('2d')!
  rx.fillStyle = '#c4c4c4'
  rx.fillRect(0, 0, TW, TH)
  // vùng ảnh nhám hơn hẳn → không hắt bóng gương làm bệt tranh
  if (image) rx.drawImage(maskedFill('#f2f2f2'), 0, 0)
  rx.save()
  rx.strokeStyle = '#333'
  rx.fillStyle = '#333'
  rx.lineJoin = 'round'
  rx.lineCap = 'round'
  drawFrontDeco(rx, '#333')
  if (!image) drawMotifLine(rx, motif)
  drawFrontText(rx, card, '#333')
  rx.restore()

  // 5) CLEARCOAT: giữ lớp phủ bóng ở viền/chữ foil, hạ gần hết trong ô ảnh
  const cc = canvas(),
    ccx = cc.getContext('2d')!
  ccx.fillStyle = '#fff'
  ccx.fillRect(0, 0, TW, TH)
  if (image) ccx.drawImage(maskedFill('#1c1c1c'), 0, 0)

  return new THREE.MeshPhysicalMaterial({
    map: tex(color, true),
    emissive: 0xffffff,
    emissiveMap: tex(em, true),
    emissiveIntensity: image ? 1.15 : 0.85,
    metalnessMap: tex(me, false),
    roughnessMap: tex(ro, false),
    metalness: 1,
    roughness: 1,
    clearcoat: 0.4,
    clearcoatMap: tex(cc, false),
    clearcoatRoughness: 0.38,
    envMapIntensity: 0.55,
  })
}

/* ─── THUMBNAIL cho lưới chọn bài ──────────────────────────────────────── */

export function makeThumbnail(card: Card): HTMLCanvasElement {
  const w = 150,
    h = 262
  const c = canvas(w, h),
    x = c.getContext('2d')!
  const g = x.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#12122c')
  g.addColorStop(1, '#070512')
  x.fillStyle = g
  x.fillRect(0, 0, w, h)

  // đốm màu nhẹ gợi tinh vân
  const nb = x.createRadialGradient(w * 0.6, h * 0.35, 4, w * 0.6, h * 0.35, w)
  nb.addColorStop(0, 'rgba(150,110,220,0.25)')
  nb.addColorStop(1, 'rgba(150,110,220,0)')
  x.fillStyle = nb
  x.fillRect(0, 0, w, h)

  const cx = w / 2,
    cy = h / 2 - 6
  x.strokeStyle = '#e7cf8f'
  x.fillStyle = '#e7cf8f'
  x.lineJoin = 'round'
  x.lineCap = 'round'
  x.lineWidth = 1.4

  const icon: Record<PlaceholderMotif, () => void> = {
    moon: () => {
      x.beginPath()
      x.arc(cx, cy, 34, Math.PI * 0.35, Math.PI * 1.65)
      x.stroke()
      x.beginPath()
      x.arc(cx + 16, cy, 34, Math.PI * 0.45, Math.PI * 1.55)
      x.stroke()
    },
    sun: () => {
      x.beginPath()
      x.arc(cx, cy, 20, 0, Math.PI * 2)
      x.stroke()
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2
        x.beginPath()
        x.moveTo(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26)
        x.lineTo(cx + Math.cos(a) * 38, cy + Math.sin(a) * 38)
        x.stroke()
      }
    },
    star: () => {
      spikeStar(x, cx, cy, 38, 12, 8)
      x.stroke()
    },
    planet: () => {
      x.beginPath()
      x.arc(cx, cy, 28, 0, Math.PI * 2)
      x.stroke()
    },
    ringed: () => {
      x.beginPath()
      x.arc(cx, cy, 22, 0, Math.PI * 2)
      x.stroke()
      x.beginPath()
      x.ellipse(cx, cy, 40, 12, -0.3, 0, Math.PI * 2)
      x.stroke()
    },
    comet: () => {
      x.beginPath()
      x.arc(cx + 12, cy - 10, 8, 0, Math.PI * 2)
      x.stroke()
      x.beginPath()
      x.moveTo(cx + 12, cy - 10)
      x.lineTo(cx - 34, cy + 34)
      x.stroke()
    },
    galaxy: () => {
      for (let arm = 0; arm < 2; arm++) {
        x.beginPath()
        for (let t = 0; t < 30; t++) {
          const ang = t * 0.2 + arm * Math.PI
          const r = 3 + t * 1.3
          const px = cx + Math.cos(ang) * r,
            py = cy + Math.sin(ang) * r * 0.7
          t ? x.lineTo(px, py) : x.moveTo(px, py)
        }
        x.stroke()
      }
    },
    nebula: () => {
      x.beginPath()
      x.ellipse(cx, cy, 40, 26, 0.3, 0, Math.PI * 2)
      x.stroke()
    },
    eclipse: () => {
      x.beginPath()
      x.arc(cx, cy, 24, 0, Math.PI * 2)
      x.stroke()
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2
        x.beginPath()
        x.moveTo(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26)
        x.lineTo(cx + Math.cos(a) * 34, cy + Math.sin(a) * 34)
        x.stroke()
      }
    },
    blackhole: () => {
      x.beginPath()
      x.ellipse(cx, cy, 40, 16, 0, 0, Math.PI * 2)
      x.stroke()
      x.beginPath()
      x.arc(cx, cy, 12, 0, Math.PI * 2)
      x.stroke()
    },
    constellation: () => {
      const pts: [number, number][] = [
        [cx - 26, cy - 22],
        [cx - 4, cy - 2],
        [cx + 22, cy - 18],
        [cx + 10, cy + 20],
        [cx - 18, cy + 24],
      ]
      x.beginPath()
      pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py)))
      x.stroke()
      for (const [px, py] of pts) {
        x.beginPath()
        x.arc(px, py, 2.4, 0, Math.PI * 2)
        x.fill()
      }
    },
  }
  icon[card.motif]()

  x.globalAlpha = 0.85
  x.strokeStyle = 'rgba(217,190,118,0.5)'
  x.lineWidth = 1.5
  x.strokeRect(6, 6, w - 12, h - 12)
  x.globalAlpha = 1

  x.fillStyle = '#e9e6f5'
  x.font = '600 11px Georgia, serif'
  x.textAlign = 'center'
  x.fillText(card.numeral, cx, h - 22)
  return c
}
