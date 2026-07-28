// Vũ đạo xáo bài kiểu "thần bài" cho ASTRA.
//
// Mỗi thao tác (Move) trả về ĐỘ LỆCH (deviation) so với chồng bài gọn, tính
// theo tiến độ q ∈ [0,1] của riêng thao tác đó. Nhờ hàm cửa sổ win(q) — bằng 0
// ở hai đầu và bằng 1 ở giữa — mọi thao tác đều "nở ra" thành hình rồi "thu về"
// chồng bài. Vì thế có thể nối 4 thao tác bất kỳ theo thứ tự nào cũng liền mạch.
//
// Có 24 thao tác; mỗi lượt xáo rút ngẫu nhiên 4 (pickMoves).

export type Vec3 = [number, number, number]
export type CardXf = { pos: Vec3; rot: Vec3 }
export type MoveFn = (i: number, n: number, q: number) => CardXf
export type Move = { name: string; label: string; dur: number; fn: MoveFn }

const TAU = Math.PI * 2

// cửa sổ mượt: 0 ở q=0 và q=1, đạt 1 ở q=0.5, vận tốc 0 ở hai đầu (sin²)
const win = (q: number) => {
  const s = Math.sin(Math.PI * q)
  return s * s
}
// tiến độ đã làm mượt (smootherstep) để mọi chuyển động vào/ra êm
const smooth = (t: number) => {
  t = t < 0 ? 0 : t > 1 ? 1 : t
  return t * t * t * (t * (t * 6 - 15) + 10)
}
// nhiễu tất định theo chỉ số lá + muối
const hash = (i: number, salt: number) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}
const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t)

const MOVES: Move[] = [
  // 1. Bát quái: tách theo đường chéo thành 8 hướng, tụ thành bát quái rồi đảo chỗ
  {
    name: 'bagua',
    label: 'Bát Quái Trận',
    dur: 3.0,
    fn: (i, _n, q) => {
      const w = win(q)
      const sector = i % 8
      const swap = smooth(q) * Math.PI // xoay nửa vòng đảo chỗ giữa chừng
      const ang = (sector / 8) * TAU + swap
      const R = 3.7 * w
      const ring = Math.floor(i / 8) * 0.06
      return {
        pos: [Math.cos(ang) * R, Math.sin(ang) * R, ring],
        rot: [0, 0, ang * w],
      }
    },
  },
  // 2. Nan quạt tròn 360°
  {
    name: 'fanCircle',
    label: 'Vòng Nguyệt Quang',
    dur: 2.6,
    fn: (i, n, q) => {
      const w = win(q)
      const u = i / Math.max(1, n - 1)
      const ang = u * TAU + smooth(q) * 0.6
      const R = 2.9 * w
      return {
        pos: [Math.cos(ang) * R, Math.sin(ang) * R, 0],
        rot: [0, 0, (ang + Math.PI / 2) * w],
      }
    },
  },
  // 3. Lốc xoáy dựng đứng (helix)
  {
    name: 'tornado',
    label: 'Lốc Tinh Vân',
    dur: 2.8,
    fn: (i, n, q) => {
      const w = win(q)
      const u = i / Math.max(1, n - 1)
      const ang = u * TAU * 2 + smooth(q) * TAU * 1.5
      const R = 1.6 * w
      return {
        pos: [Math.cos(ang) * R, (u - 0.5) * 5.2 * w, Math.sin(ang) * R],
        rot: [0, ang * w, 0.2 * w],
      }
    },
  },
  // 4. Nổ tung ra rồi hút lại
  {
    name: 'explosion',
    label: 'Vụ Nổ Sao',
    dur: 2.4,
    fn: (i, _n, q) => {
      const w = win(q)
      const th = hash(i, 1) * TAU
      const ph = Math.acos(2 * hash(i, 2) - 1)
      const R = 4.2 * w
      return {
        pos: [
          Math.sin(ph) * Math.cos(th) * R,
          Math.sin(ph) * Math.sin(th) * R,
          Math.cos(ph) * R * 0.4,
        ],
        rot: [
          (hash(i, 3) - 0.5) * 6 * w,
          (hash(i, 4) - 0.5) * 6 * w,
          (hash(i, 5) - 0.5) * 6 * w,
        ],
      }
    },
  },
  // 5. Kết thành mặt cầu (điểm Fibonacci)
  {
    name: 'sphere',
    label: 'Thiên Cầu',
    dur: 2.8,
    fn: (i, n, q) => {
      const w = win(q)
      const y = 1 - (i / Math.max(1, n - 1)) * 2
      const r = Math.sqrt(1 - y * y)
      const ang = i * 2.399963 + smooth(q) * TAU * 0.5
      const R = 2.7 * w
      return {
        pos: [Math.cos(ang) * r * R, y * R, Math.sin(ang) * r * R * 0.5],
        rot: [0, ang * w, 0],
      }
    },
  },
  // 6. ADN xoắn kép
  {
    name: 'dna',
    label: 'Xoắn Kép ADN',
    dur: 2.8,
    fn: (i, n, q) => {
      const w = win(q)
      const u = i / Math.max(1, n - 1)
      const strand = i % 2 ? Math.PI : 0
      const ang = u * TAU * 2.5 + smooth(q) * TAU + strand
      return {
        pos: [Math.cos(ang) * 1.3 * w, (u - 0.5) * 5.2 * w, Math.sin(ang) * 1.3 * w],
        rot: [0, ang * w, 0],
      }
    },
  },
  // 7. Trải ruy-băng dài trên bàn
  {
    name: 'ribbon',
    label: 'Trải Dải Ngân Hà',
    dur: 2.5,
    fn: (i, n, q) => {
      const w = win(q)
      const u = i / Math.max(1, n - 1)
      return {
        pos: [(u - 0.5) * 7.4 * w, Math.sin(u * Math.PI) * 0.5 * w, 0],
        rot: [0.12 * w, 0, -0.5 * w],
      }
    },
  },
  // 8. Cắt 3 chồng đảo chỗ
  {
    name: 'cut3',
    label: 'Tam Phân Đảo Vị',
    dur: 2.6,
    fn: (i, _n, q) => {
      const w = win(q)
      const g = i % 3
      const ang = (g / 3) * TAU + smooth(q) * TAU
      const R = 2.1 * w
      return {
        pos: [Math.cos(ang) * R, Math.sin(ang) * R, 0],
        rot: [0, 0, 0.1 * w],
      }
    },
  },
  // 9. Vòng đu quay (trụ đứng quay)
  {
    name: 'carousel',
    label: 'Vòng Xoay Chòm Sao',
    dur: 2.8,
    fn: (i, n, q) => {
      const w = win(q)
      const u = i / Math.max(1, n - 1)
      const ang = u * TAU + smooth(q) * TAU
      const R = 2.3 * w
      return {
        pos: [Math.cos(ang) * R, (u - 0.5) * 2.6 * w, Math.sin(ang) * R],
        rot: [0, ang * w, 0],
      }
    },
  },
  // 10. Bung cánh hoa
  {
    name: 'bloom',
    label: 'Nở Đài Hoa',
    dur: 2.5,
    fn: (i, n, q) => {
      const w = win(q)
      const u = i / Math.max(1, n - 1)
      const ang = u * TAU
      const R = 1.5 * w
      return {
        pos: [Math.cos(ang) * R, Math.sin(ang) * R, 0.4 * w],
        rot: [-1.1 * w, 0, ang * w],
      }
    },
  },
  // 11. Xoáy nước hút vào tâm
  {
    name: 'vortex',
    label: 'Xoáy Hư Không',
    dur: 2.6,
    fn: (i, n, q) => {
      const w = win(q)
      const u = i / Math.max(1, n - 1)
      const ang = u * TAU * 4 + smooth(q) * TAU * 3
      const R = (1 - u) * 3.2 * w
      return {
        pos: [Math.cos(ang) * R, Math.sin(ang) * R, 0],
        rot: [0, 0, ang * w * 0.3],
      }
    },
  },
  // 12. Hai cánh tay thiên hà
  {
    name: 'galaxy',
    label: 'Cánh Tay Thiên Hà',
    dur: 2.8,
    fn: (i, n, q) => {
      const w = win(q)
      const u = i / Math.max(1, n - 1)
      const arm = i % 2 ? Math.PI : 0
      const ang = u * TAU * 1.5 + smooth(q) * TAU + arm
      const R = u * 3.3 * w
      return {
        pos: [Math.cos(ang) * R, Math.sin(ang) * R, 0],
        rot: [0, 0, ang * w * 0.4],
      }
    },
  },
  // 13. Vỡ vụn ngẫu nhiên rồi tái hợp
  {
    name: 'shatter',
    label: 'Tan Rồi Tụ',
    dur: 2.4,
    fn: (i, _n, q) => {
      const w = win(q)
      return {
        pos: [
          (hash(i, 6) - 0.5) * 7 * w,
          (hash(i, 7) - 0.5) * 4.6 * w,
          (hash(i, 8) - 0.5) * 1.4 * w,
        ],
        rot: [
          (hash(i, 9) - 0.5) * 3 * w,
          (hash(i, 10) - 0.5) * 3 * w,
          (hash(i, 11) - 0.5) * 3 * w,
        ],
      }
    },
  },
  // 14. Đàn xếp: giãn ra rồi nén lại theo sóng
  {
    name: 'accordion',
    label: 'Phong Cầm',
    dur: 2.4,
    fn: (i, n, q) => {
      const w = win(q)
      const u = i / Math.max(1, n - 1)
      return {
        pos: [
          (u - 0.5) * 7.6 * w,
          Math.sin(u * Math.PI * 6 + smooth(q) * TAU) * 0.7 * w,
          0,
        ],
        rot: [0, 0, Math.sin(u * Math.PI * 6) * 0.3 * w],
      }
    },
  },
  // 15. Chạy theo số 8 (lemniscate)
  {
    name: 'figure8',
    label: 'Vô Cực',
    dur: 2.8,
    fn: (i, n, q) => {
      const w = win(q)
      const u = i / Math.max(1, n - 1)
      const t = u * TAU + smooth(q) * TAU
      const d = 1 + Math.sin(t) * Math.sin(t)
      return {
        pos: [(2.9 * Math.cos(t)) / d * w, (2.9 * Math.cos(t) * Math.sin(t)) / d * w, 0],
        rot: [0, 0, t * w * 0.2],
      }
    },
  },
  // 16. Bốn cột trụ dâng lên rồi nhập lại
  {
    name: 'pillars',
    label: 'Tứ Trụ',
    dur: 2.6,
    fn: (i, n, q) => {
      const w = win(q)
      const col = i % 4
      const row = Math.floor(i / 4)
      const x = (col - 1.5) * 1.7
      return {
        pos: [x * w, (row - n / 8) * 0.34 * w, 0],
        rot: [0, 0, 0],
      }
    },
  },
  // 17. Quạt sóng nửa vòng
  {
    name: 'waveFan',
    label: 'Quạt Sóng',
    dur: 2.6,
    fn: (i, n, q) => {
      const w = win(q)
      const u = i / Math.max(1, n - 1)
      const ang = (u - 0.5) * Math.PI * 1.2
      const R = 3.0 * w
      return {
        pos: [
          Math.sin(ang) * R,
          -Math.cos(ang) * R + 1.8 * w + Math.sin(u * Math.PI * 4 + smooth(q) * TAU) * 0.4 * w,
          0,
        ],
        rot: [0, 0, -ang * w],
      }
    },
  },
  // 18. Chong chóng 4 cánh chéo quay
  {
    name: 'pinwheel',
    label: 'Chong Chóng',
    dur: 2.6,
    fn: (i, n, q) => {
      const w = win(q)
      const u = i / Math.max(1, n - 1)
      const arm = i % 4
      const spin = smooth(q) * TAU
      const ang = (arm / 4) * TAU + Math.PI / 4 + spin
      const R = (0.3 + u) * 2.6 * w
      return {
        pos: [Math.cos(ang) * R, Math.sin(ang) * R, 0],
        rot: [0, 0, ang * w],
      }
    },
  },
  // 19. Ba vành đai đồng tâm quay khác tốc
  {
    name: 'orbitRings',
    label: 'Tam Vành Quỹ Đạo',
    dur: 2.8,
    fn: (i, n, q) => {
      const w = win(q)
      const u = i / Math.max(1, n - 1)
      const ring = i % 3
      const R = (1.4 + ring * 0.95) * w
      const ang = u * TAU + smooth(q) * TAU * (1 + ring * 0.6)
      return {
        pos: [Math.cos(ang) * R, Math.sin(ang) * R, 0],
        rot: [0, 0, ang * w * 0.4],
      }
    },
  },
  // 20. Domino: lần lượt lật 360° rồi về chỗ
  {
    name: 'domino',
    label: 'Cờ Domino',
    dur: 2.8,
    fn: (i, n, q) => {
      const w = win(q)
      const u = i / Math.max(1, n - 1)
      const local = clamp01((q - u * 0.55) / 0.45)
      return {
        pos: [(u - 0.5) * 4.2 * w, 0, 0],
        rot: [0, smooth(local) * TAU, 0],
      }
    },
  },
  // 21. Nhịp đập: vành nở rồi co theo nhịp
  {
    name: 'pulse',
    label: 'Nhịp Vũ Trụ',
    dur: 2.6,
    fn: (i, n, q) => {
      const w = win(q)
      const u = i / Math.max(1, n - 1)
      const ang = u * TAU
      const R = 2.2 * w * (0.62 + 0.38 * Math.sin(smooth(q) * TAU * 3))
      return {
        pos: [Math.cos(ang) * R, Math.sin(ang) * R, 0],
        rot: [0, 0, (ang + Math.PI / 2) * w],
      }
    },
  },
  // 22. Tia sét zíc-zắc
  {
    name: 'lightning',
    label: 'Tia Sét',
    dur: 2.4,
    fn: (i, n, q) => {
      const w = win(q)
      const u = i / Math.max(1, n - 1)
      return {
        pos: [
          ((i % 2) * 2 - 1) * 1.3 * w + (hash(i, 12) - 0.5) * 0.4 * w,
          (u - 0.5) * 6.0 * w,
          (hash(i, 13) - 0.5) * 0.8 * w,
        ],
        rot: [0, 0, ((i % 2) * 2 - 1) * 0.4 * w],
      }
    },
  },
  // 23. Cung cười (vòng cầu vồng) trải ra
  {
    name: 'arc',
    label: 'Cầu Vồng Sao',
    dur: 2.5,
    fn: (i, n, q) => {
      const w = win(q)
      const u = i / Math.max(1, n - 1)
      return {
        pos: [(u - 0.5) * 6.2 * w, Math.sin(u * Math.PI) * 2.4 * w - 0.6 * w, 0],
        rot: [0, 0, (u - 0.5) * 1.2 * w],
      }
    },
  },
  // 24. Phóng bài về phía người xem theo đợt
  {
    name: 'throw',
    label: 'Phi Bài',
    dur: 2.6,
    fn: (i, n, q) => {
      const w = win(q)
      const u = i / Math.max(1, n - 1)
      const local = clamp01((q - u * 0.6) / 0.4)
      const pop = win(local)
      return {
        pos: [(u - 0.5) * 3.2 * w, (hash(i, 14) - 0.5) * 1.2 * w, 2.8 * pop],
        rot: [(hash(i, 15) - 0.5) * 1.5 * pop, 0, (hash(i, 16) - 0.5) * 1.5 * pop],
      }
    },
  },
]

export const ALL_MOVES = MOVES
export const smootherstep = smooth

// Rút ngẫu nhiên `count` thao tác khác nhau (mặc định 4)
export function pickMoves(count = 4): Move[] {
  const pool = [...MOVES]
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return pool.slice(0, Math.min(count, pool.length))
}
