# ASTRA — Bộ bài Vũ trụ · Plan chạy trong VS Code

Tài liệu này vừa là **kế hoạch** vừa là **starter chạy được**. Làm theo từ trên xuống là có một app React + Three.js hiển thị lá bài 3D vũ trụ, sau đó mở rộng theo lộ trình.

---

## 0. Định vị (nhắc lại để không lạc hướng)

Sản phẩm không "tiên tri tương lai". Nó là **nghi thức phản chiếu để ra quyết định rõ ràng** (decision-clarity ritual): lá bài là cú hích ngẫu nhiên có cấu trúc giúp người dùng nhìn tình huống từ góc mới và tự phóng chiếu trực giác. Ba con hào: (1) chất lượng nghi thức 3D, (2) art direction bộ bài vũ trụ nhất quán, (3) nhật ký cá nhân theo thời gian.

Chủ đề hình ảnh: **Vũ trụ** — hiện đại, tinh tế, phát sáng. Không dùng phong cách tối giản kiểu Nhật.

---

## 1. Công nghệ & lý do

| Thành phần | Chọn                                                        | Lý do                                                                    |
| ---------- | ----------------------------------------------------------- | ------------------------------------------------------------------------ |
| Build tool | **Vite**                                                    | Nhẹ, hot-reload nhanh                                                    |
| UI         | **React + TypeScript**                                      | Chuẩn cho R3F                                                            |
| 3D         | **@react-three/fiber** + **@react-three/drei**              | Viết Three.js kiểu React, có sẵn `Environment`, `OrbitControls`, `Float` |
| Hiệu ứng   | **@react-three/postprocessing** (Bloom)                     | Làm sao/hoạ tiết vũ trụ _phát sáng_ — cú "wow" chính                     |
| State      | `useState` (giai đoạn đầu), **zustand** (khi lên nhiều màn) | Đơn giản trước, mở rộng sau                                              |

---

## 2. Khởi tạo (chạy trong terminal VS Code)

```bash
npm create vite@latest astra-tarot -- --template react-ts
cd astra-tarot
npm install
npm install three @react-three/fiber @react-three/drei @react-three/postprocessing
npm install -D @types/three
npm run dev
```

Mở thư mục `astra-tarot` trong VS Code, rồi thay/thêm các file ở mục 4.

---

## 3. Cấu trúc thư mục

```
astra-tarot/
├─ src/
│  ├─ lib/
│  │  └─ textures.ts        # sinh texture bằng canvas (khung foil + minh hoạ + emissive)
│  ├─ components/
│  │  └─ TarotCard.tsx      # lá bài 3D (hình học + vật liệu + lật)
│  ├─ App.tsx               # Canvas, ánh sáng, Bloom, UI overlay
│  ├─ index.css             # style overlay
│  └─ main.tsx              # (giữ nguyên của Vite)
```

---

## 4. Code lõi

### 4.1 `src/lib/textures.ts`

Đây là trái tim của quy trình 78 lá: hàm `drawLine` (khung + hoạ tiết foil) được tái sử dụng 4 lần cho 4 bản đồ (màu / metalness / roughness / emissive). Khi làm bộ thật, bạn **giữ nguyên khung**, chỉ thay phần minh hoạ trung tâm bằng ảnh AI.

```ts
import * as THREE from 'three'

const TW = 1024,
  TH = 1792
type Ctx = CanvasRenderingContext2D
export type Motif = 'moon' | 'star'

// starfield cố định (seed) để mọi lớp trùng khớp
const STARS: { x: number; y: number; r: number; a: number }[] = []
;(() => {
  let s = 20250716
  const rnd = () => (
    (s = (s * 1103515245 + 12345) & 0x7fffffff),
    s / 0x7fffffff
  )
  for (let i = 0; i < 300; i++)
    STARS.push({
      x: rnd() * TW,
      y: rnd() * TH,
      r: rnd() * 1.8 + 0.4,
      a: rnd() * 0.7 + 0.25,
    })
})()
const NEBULA: [number, number, number, string][] = [
  [TW * 0.3, TH * 0.3, 560, 'rgba(120,80,210,'],
  [TW * 0.74, TH * 0.66, 600, 'rgba(40,140,175,'],
  [TW * 0.56, TH * 0.13, 430, 'rgba(180,70,150,'],
]

const canvas = () =>
  Object.assign(document.createElement('canvas'), { width: TW, height: TH })

function fillSpace(x: Ctx) {
  const g = x.createLinearGradient(0, 0, 0, TH)
  g.addColorStop(0, '#0a0a1e')
  g.addColorStop(0.5, '#130f30')
  g.addColorStop(1, '#070512')
  x.fillStyle = g
  x.fillRect(0, 0, TW, TH)
  for (const [nx, ny, nr, c] of NEBULA) {
    const rg = x.createRadialGradient(nx, ny, 0, nx, ny, nr)
    rg.addColorStop(0, c + '0.30)')
    rg.addColorStop(1, c + '0)')
    x.fillStyle = rg
    x.fillRect(0, 0, TW, TH)
  }
}
function drawStars(x: Ctx, bright: boolean) {
  for (const s of STARS) {
    x.beginPath()
    x.arc(s.x, s.y, s.r, 0, Math.PI * 2)
    x.fillStyle = bright
      ? `rgba(255,255,255,${Math.min(1, s.a + 0.35)})`
      : `rgba(220,224,255,${s.a})`
    x.fill()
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

// thân sáng của hoạ tiết (KHÔNG kim loại) — vẽ trên lớp màu + emissive
function drawBody(x: Ctx, motif: Motif, mode: 'color' | 'emissive') {
  const cx = TW / 2,
    cy = TH / 2 - 30,
    emis = mode === 'emissive'
  x.save()
  if (motif === 'moon') {
    const rg = x.createRadialGradient(cx - 70, cy - 70, 20, cx, cy, 240)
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
    x.arc(cx, cy, 240, 0, Math.PI * 2)
    x.fill()
    x.save()
    x.beginPath()
    x.arc(cx, cy, 240, 0, Math.PI * 2)
    x.clip()
    if (emis) {
      x.globalCompositeOperation = 'destination-out'
      x.fillStyle = '#000'
    } else {
      x.fillStyle = '#0c0a1e'
    }
    x.beginPath()
    x.arc(cx + 140, cy - 24, 232, 0, Math.PI * 2)
    x.fill()
    x.restore()
  } else {
    const rg = x.createRadialGradient(cx, cy, 4, cx, cy, 300)
    if (emis) {
      rg.addColorStop(0, 'rgba(255,250,235,1)')
      rg.addColorStop(0.35, 'rgba(255,215,150,0.32)')
      rg.addColorStop(1, 'rgba(0,0,0,0)')
    } else {
      rg.addColorStop(0, '#fff6e2')
      rg.addColorStop(0.4, 'rgba(240,200,120,0.42)')
      rg.addColorStop(1, 'rgba(240,200,120,0)')
    }
    x.fillStyle = rg
    x.beginPath()
    x.arc(cx, cy, 300, 0, Math.PI * 2)
    x.fill()
  }
  x.restore()
}

// lớp FOIL (vàng kim loại): khung, quỹ đạo, chòm sao, sparkle, chữ
function drawLine(x: Ctx, motif: Motif, color: string | CanvasGradient) {
  const cx = TW / 2,
    cy = TH / 2 - 30
  x.save()
  x.strokeStyle = color
  x.fillStyle = color
  x.lineJoin = 'round'
  x.lineCap = 'round'
  x.lineWidth = 3
  x.strokeRect(70, 70, TW - 140, TH - 140)
  x.lineWidth = 1.2
  x.strokeRect(92, 92, TW - 184, TH - 184)
  for (const [px, py] of [
    [92, 92],
    [TW - 92, 92],
    [92, TH - 92],
    [TW - 92, TH - 92],
  ])
    sparkle(x, px, py, 13)

  if (motif === 'moon') {
    x.lineWidth = 2.5
    x.beginPath()
    x.ellipse(cx, cy, 330, 300, -0.3, 0, Math.PI * 2)
    x.stroke()
    const a = -0.9
    x.beginPath()
    x.arc(cx + Math.cos(a) * 330, cy + Math.sin(a) * 300, 10, 0, Math.PI * 2)
    x.fill()
    for (const [dx, dy, s] of [
      [-300, -330, 16],
      [320, 300, 14],
      [-330, 260, 10],
    ])
      sparkle(x, cx + dx, cy + dy, s)
  } else {
    x.lineWidth = 2.5
    const spikes = 8,
      ro = 250,
      ri = 64
    x.beginPath()
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 ? ri : ro,
        ang = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2
      const px = cx + Math.cos(ang) * r,
        py = cy + Math.sin(ang) * r
      i ? x.lineTo(px, py) : x.moveTo(px, py)
    }
    x.closePath()
    x.stroke()
    const cst = [
      [cx - 320, cy - 300],
      [cx - 250, cy - 180],
      [cx - 300, cy + 280],
      [cx + 300, cy - 240],
      [cx + 340, cy + 300],
    ]
    x.lineWidth = 1
    x.beginPath()
    x.moveTo(cst[0][0], cst[0][1])
    x.lineTo(cst[1][0], cst[1][1])
    x.lineTo(cst[2][0], cst[2][1])
    x.stroke()
    for (const [px, py] of cst) sparkle(x, px, py, 12)
  }
  spaced(
    x,
    motif === 'moon' ? 'XVIII' : 'XVII',
    cx,
    200,
    '500 58px Georgia, serif',
    8,
    color,
  )
  spaced(
    x,
    motif === 'moon' ? 'THE MOON' : 'THE STAR',
    cx,
    TH - 190,
    '500 74px Georgia, serif',
    14,
    color,
  )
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

export function makeFrontMaterial(motif: Motif) {
  const color = canvas(),
    cx = color.getContext('2d')!
  fillSpace(cx)
  drawStars(cx, false)
  drawBody(cx, motif, 'color')
  drawLine(cx, motif, goldGrad(cx))

  const em = canvas(),
    ex = em.getContext('2d')!
  ex.fillStyle = '#000'
  ex.fillRect(0, 0, TW, TH)
  drawStars(ex, true)
  drawBody(ex, motif, 'emissive')
  drawLine(ex, motif, '#6a5a2a')

  const me = canvas(),
    mx = me.getContext('2d')!
  mx.fillStyle = '#000'
  mx.fillRect(0, 0, TW, TH)
  drawLine(mx, motif, '#fff')

  const ro = canvas(),
    rx = ro.getContext('2d')!
  rx.fillStyle = '#c4c4c4'
  rx.fillRect(0, 0, TW, TH)
  drawLine(rx, motif, '#333')

  return new THREE.MeshPhysicalMaterial({
    map: tex(color, true),
    emissive: 0xffffff,
    emissiveMap: tex(em, true),
    emissiveIntensity: 0.9,
    metalnessMap: tex(me, false),
    roughnessMap: tex(ro, false),
    metalness: 1,
    roughness: 1,
    clearcoat: 0.4,
    clearcoatRoughness: 0.38,
    envMapIntensity: 0.55,
  })
}

export function makeBackMaterial() {
  const c = canvas(),
    x = c.getContext('2d')!
  fillSpace(x)
  drawStars(x, false)
  const cx = TW / 2,
    cy = TH / 2
  x.strokeStyle = 'rgba(226,201,135,0.55)'
  x.lineWidth = 2.5
  for (const [rx, ry, rot] of [
    [300, 150, -0.35],
    [380, 220, 0.25],
    [200, 300, 0.1],
  ]) {
    x.beginPath()
    x.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2)
    x.stroke()
  }
  const pg = x.createRadialGradient(cx - 30, cy - 30, 8, cx, cy, 92)
  pg.addColorStop(0, '#f4ead0')
  pg.addColorStop(1, '#8a6f3a')
  x.fillStyle = pg
  x.beginPath()
  x.arc(cx, cy, 92, 0, Math.PI * 2)
  x.fill()
  x.strokeStyle = '#e2c987'
  x.lineWidth = 4
  x.beginPath()
  x.ellipse(cx, cy, 152, 44, 0.35, 0, Math.PI * 2)
  x.stroke()
  x.strokeStyle = 'rgba(226,201,135,0.8)'
  x.lineWidth = 3
  x.strokeRect(70, 70, TW - 140, TH - 140)

  const em = canvas(),
    ex = em.getContext('2d')!
  ex.fillStyle = '#000'
  ex.fillRect(0, 0, TW, TH)
  drawStars(ex, true)
  const eg = ex.createRadialGradient(cx, cy, 4, cx, cy, 120)
  eg.addColorStop(0, 'rgba(245,235,205,0.85)')
  eg.addColorStop(0.6, 'rgba(180,150,80,0.2)')
  eg.addColorStop(1, 'rgba(0,0,0,0)')
  ex.fillStyle = eg
  ex.beginPath()
  ex.arc(cx, cy, 120, 0, Math.PI * 2)
  ex.fill()

  return new THREE.MeshPhysicalMaterial({
    map: tex(c, true),
    emissive: 0xffffff,
    emissiveMap: tex(em, true),
    emissiveIntensity: 0.7,
    metalness: 0.35,
    roughness: 0.5,
    clearcoat: 0.35,
    clearcoatRoughness: 0.4,
    envMapIntensity: 0.5,
  })
}
```

### 4.2 `src/components/TarotCard.tsx`

```tsx
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Float } from '@react-three/drei'
import * as THREE from 'three'
import {
  makeFrontMaterial,
  makeBackMaterial,
  type Motif,
} from '../lib/textures'

const W = 2.5,
  H = 4.375,
  D = 0.07,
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

export function TarotCard({
  motif,
  flipped,
}: {
  motif: Motif
  flipped: boolean
}) {
  const group = useRef<THREE.Group>(null!)

  const { bodyGeo, artGeo } = useMemo(() => {
    const bodyGeo = new THREE.ExtrudeGeometry(roundedRect(W, H, R), {
      depth: D,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 3,
      curveSegments: 32,
    })
    bodyGeo.center()
    const artGeo = new THREE.ShapeGeometry(
      roundedRect(W - 0.1, H - 0.1, R * 0.82),
    )
    fixUV(artGeo)
    return { bodyGeo, artGeo }
  }, [])

  const faces = useMemo(
    () => ({
      moon: makeFrontMaterial('moon'),
      star: makeFrontMaterial('star'),
    }),
    [],
  )
  const back = useMemo(() => makeBackMaterial(), [])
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

  useFrame(() => {
    const target = flipped ? Math.PI : 0
    group.current.rotation.y += (target - group.current.rotation.y) * 0.12
  })

  return (
    <Float speed={1.2} rotationIntensity={0.15} floatIntensity={0.4}>
      <group ref={group}>
        <mesh geometry={bodyGeo} material={bodyMat} />
        <mesh
          geometry={artGeo}
          material={faces[motif]}
          position={[0, 0, D / 2 + 0.021]}
        />
        <mesh
          geometry={artGeo}
          material={back}
          position={[0, 0, -(D / 2 + 0.021)]}
          rotation={[0, Math.PI, 0]}
        />
      </group>
    </Float>
  )
}
```

### 4.3 `src/App.tsx`

```tsx
import { useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls, Environment } from '@react-three/drei'
import { EffectComposer, Bloom } from '@react-three/postprocessing'
import { TarotCard } from './components/TarotCard'
import type { Motif } from './lib/textures'
import './index.css'

export default function App() {
  const [motif, setMotif] = useState<Motif>('moon')
  const [flipped, setFlipped] = useState(false)

  return (
    <div className='app'>
      <Canvas
        camera={{ position: [0, 0, 8.4], fov: 35 }}
        gl={{ antialias: true }}
      >
        <color attach='background' args={['#05060f']} />
        <hemisphereLight args={['#9aa6d6', '#0d0b18', 0.6]} />
        <directionalLight
          position={[-4, 5, 6]}
          intensity={2.2}
          color='#fff2dd'
        />
        <directionalLight
          position={[3, -2, -5]}
          intensity={1.6}
          color='#6f7bb0'
        />
        <Environment preset='night' />
        <TarotCard motif={motif} flipped={flipped} />
        <OrbitControls enablePan={false} minDistance={5} maxDistance={12} />
        <EffectComposer>
          <Bloom
            mipmapBlur
            intensity={0.7}
            luminanceThreshold={0.25}
            luminanceSmoothing={0.2}
          />
        </EffectComposer>
      </Canvas>

      <div className='ui top'>
        <div className='brand'>ASTRA</div>
        <div className='sub'>The Cosmos Deck · Prototype</div>
      </div>
      <div className='ui controls'>
        <button onClick={() => setFlipped((f) => !f)}>Lật bài</button>
        <button
          onClick={() => setMotif((m) => (m === 'moon' ? 'star' : 'moon'))}
        >
          Đổi lá
        </button>
      </div>
    </div>
  )
}
```

### 4.4 `src/index.css`

```css
* {
  margin: 0;
  box-sizing: border-box;
}
html,
body,
#root,
.app {
  height: 100%;
}
body {
  background: radial-gradient(
    120% 90% at 50% 32%,
    #171a3a 0%,
    #0a0b1e 52%,
    #04040c 100%
  );
  color: #e9e6f5;
  font-family: 'Iowan Old Style', Georgia, serif;
  overflow: hidden;
}
.app {
  position: relative;
}
.ui {
  position: fixed;
  pointer-events: none;
}
.top {
  top: 22px;
  left: 32px;
}
.brand {
  letter-spacing: 0.34em;
  color: #f0dfa6;
  font-size: 28px;
}
.sub {
  margin-top: 6px;
  letter-spacing: 0.42em;
  text-transform: uppercase;
  font-size: 11px;
  color: #7f88ad;
  font-family: system-ui, sans-serif;
}
.controls {
  bottom: 26px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  gap: 10px;
  pointer-events: auto;
  background: rgba(8, 9, 22, 0.5);
  backdrop-filter: blur(8px);
  border: 1px solid rgba(217, 190, 118, 0.22);
  border-radius: 999px;
  padding: 8px 10px;
}
.controls button {
  font-family: system-ui, sans-serif;
  font-size: 12px;
  color: #e9e6f5;
  background: transparent;
  border: 1px solid rgba(217, 190, 118, 0.28);
  border-radius: 999px;
  padding: 9px 16px;
  cursor: pointer;
}
.controls button:hover {
  border-color: #d9be76;
  color: #f0dfa6;
}
```

Chạy `npm run dev` → mở link localhost. Kéo chuột để xoay (OrbitControls), Bloom sẽ làm sao và hoạ tiết vàng phát sáng.

---

## 5. Lộ trình (milestones)

| Mốc    | Nội dung                                                                                                                     | Kết quả kiểm chứng                      |
| ------ | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| **M0** | Scaffold + 1 lá bài 3D vũ trụ (mục 4)                                                                                        | Lá bài đẹp, phát sáng, xoay mượt        |
| **M1** | Trải 3 lá (Quá khứ–Hiện tại–Tương lai) + hoạt cảnh **trộn → rút → lật**                                                      | Một lượt bói hoàn chỉnh về mặt hình ảnh |
| **M2** | Dữ liệu bộ bài: `cards.json` (78 lá: tên, nghĩa xuôi/ngược, từ khoá) + pipeline texture (khung cố định + ảnh AI trung tâm)   | Bộ bài đồng nhất                        |
| **M3** | Lớp AI diễn giải: nhập câu hỏi + lá rút → bài đọc mạch lạc (gọi Claude API qua một backend nhỏ, **không để key ở frontend**) | Bài đọc cá nhân hoá                     |
| **M4** | Nhật ký: lưu câu hỏi / lá / quyết định (localStorage → sau này là DB)                                                        | Vòng lặp quay lại                       |
| **M5** | Thống kê cá nhân theo thời gian (chủ đề hay hỏi, mẫu quyết định)                                                             | Giá trị giữ chân thật                   |
| **M6** | Freemium + deploy (Vercel)                                                                                                   | Sản phẩm cho người khác dùng            |

**Nguyên tắc:** đừng nhảy cóc. M0 phải "đã tay" rồi mới sang M1.

---

## 6. Giao việc cho Claude Code (trong VS Code)

Mở thư mục dự án, gọi Claude Code và giao theo từng mốc, ví dụ prompt:

> "Dự án React + @react-three/fiber trong thư mục này. Đọc `PLAN.md`. Hãy hiện thực **M1**: dựng spread 3 lá Quá khứ–Hiện tại–Tương lai, thêm hoạt cảnh trộn bài → rút → lật lần lượt, dùng lại component `TarotCard`. Giữ nguyên phong cách vũ trụ. Không sửa M0 đang chạy tốt."

Mẹo: giao **một mốc mỗi lần**, yêu cầu Claude Code chạy thử (`npm run dev`) và tự sửa lỗi build trước khi báo xong. Với các mốc nặng (M2 pipeline, M3 backend AI) nên bật model mạnh nhất bạn có trong Claude Code.

---

## 7. Ghi nhớ về định vị (đưa vào copy sản phẩm)

Trong app nên có một dòng rõ ràng: đây là công cụ để **phản tư và giải trí**, không thay thế tư vấn chuyên môn cho các quyết định lớn (sức khoẻ, tài chính, pháp lý). Vừa bảo vệ người dùng, vừa giữ uy tín thương hiệu — và hợp với định vị "decision-clarity" ở mục 0.
