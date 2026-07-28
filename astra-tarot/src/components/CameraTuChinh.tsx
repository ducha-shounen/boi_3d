// Chỉnh camera theo tỉ lệ khung hình.
//
// Ba lá nằm ở x = -2.2 / 0 / +2.2 (SLOTS). Trên màn hình ngang thì camera mặc
// định (z=8.4, fov=35) ôm vừa. Trên màn DỌC của điện thoại, bề ngang nhìn thấy
// hẹp đi rất nhiều nên hai lá hai bên bị cắt mất — phải lùi camera ra xa.
//
// Ứng dụng phục vụ chính là mobile nên đây là thứ bắt buộc, không phải tinh
// chỉnh cho đẹp.

import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { PerspectiveCamera } from 'three'
import { heSoLerp } from '../lib/nhipDong'

// Bề ngang (đơn vị world) cần nhìn thấy để 3 lá + lề không bị cắt.
const BE_NGANG_CAN = 6.2
const Z_TOI_THIEU = 7.2
const Z_TOI_DA = 15
// Khoảng cách gốc của bản desktop — giữ nguyên để bố cục không đổi so với trước.
const Z_MAC_DINH = 8.4

// Chế độ mobile chỉ có MỘT lá ở giữa nên cần ít bề ngang hơn hẳn — nhờ vậy
// camera tiến lại gần và lá hiện to, thấy rõ hoa văn.
const BE_NGANG_MOT_LA = 2.5

// Tốc độ lia máy khi đổi khung hình. Trên iPhone dọc, hai khung hình cách nhau
// z=15 → z≈8.6, tức to lên 1.74 lần; nhảy thẳng thì đọc ra thành "bộ bài tự
// dưng phóng to". Lia trong khoảng nửa giây thì thành một cú zoom có chủ ý.
const TOC_DO_LIA = 2.6

export function CameraTuChinh({
  dangTraiBai,
  motLaMotLuc = false,
}: {
  dangTraiBai: boolean
  /** Mobile: chỉ một lá ở giữa, hai lá kia nép sang bên làm nền. */
  motLaMotLuc?: boolean
}) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const size = useThree((s) => s.size)

  // Khoảng cách mong muốn tới gốc toạ độ. Tính ở đây, còn việc đi tới đó là
  // của useFrame bên dưới.
  const dich = useRef<number | null>(null)
  const daDatLanDau = useRef(false)

  useEffect(() => {
    const aspect = size.width / size.height

    // Màn ngang rộng (desktop) vốn đã thừa bề ngang — đừng đụng vào, cứ giữ
    // đúng khoảng cách gốc. Kéo camera lại gần ở đây chỉ làm ba lá phình to
    // và tràn xuống che mất phần chữ bên dưới.
    if (aspect >= 1.3) {
      dich.current = Z_MAC_DINH
      return
    }

    // Nửa bề ngang nhìn thấy ở khoảng cách z:
    //   halfW = z * tan(fov/2) * aspect
    // Giải ngược ra z cần thiết để halfW >= beNgangCan / 2.
    const beNgangCan = motLaMotLuc ? BE_NGANG_MOT_LA : BE_NGANG_CAN
    const fovRad = (camera.fov * Math.PI) / 180
    const canZ = beNgangCan / 2 / (Math.tan(fovRad / 2) * aspect)

    // Khi chưa trải bài chỉ có một chồng bài ở giữa → không cần lùi xa.
    dich.current = dangTraiBai
      ? Math.min(Z_TOI_DA, Math.max(Z_TOI_THIEU, canZ))
      : Math.min(Z_TOI_DA, Math.max(Z_TOI_THIEU, canZ * 0.72))
  }, [camera, size.width, size.height, dangTraiBai, motLaMotLuc])

  useFrame((_, delta) => {
    const d = dich.current
    if (d === null) return

    // Lần đầu thì đặt thẳng — chưa có gì để lia từ đó.
    if (!daDatLanDau.current) {
      daDatLanDau.current = true
      camera.position.set(0, 0, d)
      return
    }

    const xa = camera.position.length()
    if (xa < 0.001) {
      camera.position.set(0, 0, d)
      return
    }

    // Tới nơi rồi thì BUÔNG HẲN camera ra: OrbitControls phải được toàn quyền,
    // nếu không mỗi khung hình ta lại kéo nó về và người dùng không xoay nổi.
    if (Math.abs(d - xa) < 0.004) return

    // Co giãn theo VECTƠ chứ không gán thẳng z: giữ nguyên hướng nhìn mà người
    // dùng đã xoay tới, chỉ đổi khoảng cách.
    const moi = xa + (d - xa) * heSoLerp(delta, TOC_DO_LIA)
    camera.position.multiplyScalar(moi / xa)
  })

  return null
}
