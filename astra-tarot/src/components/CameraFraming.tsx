// Lùi camera trên màn dọc để hai lá bên không bị cắt. Bắt buộc vì app phục vụ
// chính là mobile, không phải tinh chỉnh cho đẹp.

import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Vector3, type PerspectiveCamera } from 'three'
import { lerpFactor } from '../lib/easing'

// Bề ngang (đơn vị world) cần thấy để 3 lá + lề không bị cắt.
const REQUIRED_WIDTH = 6.2
const Z_MIN = 7.2
const Z_MAX = 15
const Z_DEFAULT = 8.4
// Mobile chỉ có một lá ở giữa nên cần ít bề ngang hơn hẳn.
const SINGLE_CARD_WIDTH = 2.5
const PAN_SPEED = 2.6
const FRONT = new Vector3(0, 0, 1)
const dir = new Vector3()

export function CameraFraming({
  isDealing,
  singleCardMode = false,
  recenter = false,
}: {
  isDealing: boolean
  /** Mobile: chỉ một lá ở giữa, hai lá kia nép sang bên làm nền. */
  singleCardMode?: boolean
  /** Đưa camera về nhìn thẳng — dùng khi đã tắt OrbitControls, người dùng không tự xoay về được. */
  recenter?: boolean
}) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const size = useThree((s) => s.size)

  const targetDistance = useRef<number | null>(null)
  const hasSetInitial = useRef(false)

  useEffect(() => {
    const aspect = size.width / size.height

    // Màn ngang vốn thừa bề ngang. Kéo camera lại gần ở đây chỉ làm ba lá phình
    // to và tràn xuống che mất phần chữ.
    if (aspect >= 1.3) {
      targetDistance.current = Z_DEFAULT
      return
    }

    // halfW = z · tan(fov/2) · aspect → giải ngược ra z để halfW ≥ requiredWidth/2.
    const requiredWidth = singleCardMode ? SINGLE_CARD_WIDTH : REQUIRED_WIDTH
    const fovRad = (camera.fov * Math.PI) / 180
    const neededZ = requiredWidth / 2 / (Math.tan(fovRad / 2) * aspect)

    targetDistance.current = isDealing
      ? Math.min(Z_MAX, Math.max(Z_MIN, neededZ))
      : Math.min(Z_MAX, Math.max(Z_MIN, neededZ * 0.72))
  }, [camera, size.width, size.height, isDealing, singleCardMode])

  useFrame((_, delta) => {
    const d = targetDistance.current
    if (d === null) return

    if (!hasSetInitial.current) {
      hasSetInitial.current = true
      camera.position.set(0, 0, d)
      return
    }

    const currentDistance = camera.position.length()
    if (currentDistance < 0.001) {
      camera.position.set(0, 0, d)
      return
    }

    dir.copy(camera.position).divideScalar(currentDistance)
    const aligned = !recenter || dir.dot(FRONT) > 0.99995

    // Tới nơi thì BUÔNG HẲN camera ra, nếu không mỗi khung hình lại kéo nó về
    // và người dùng không xoay nổi bằng OrbitControls.
    if (aligned && Math.abs(d - currentDistance) < 0.004) return

    const f = lerpFactor(delta, PAN_SPEED)
    const next = currentDistance + (d - currentDistance) * f
    if (recenter) {
      // Ngay sau lưng bộ bài thì lerp ra vectơ 0, đẩy lệch sang một bên trước.
      if (dir.z < -0.999) dir.x += 0.01
      dir.lerp(FRONT, aligned ? 1 : f).normalize()
      camera.position.copy(dir).multiplyScalar(next)
      camera.lookAt(0, 0, 0)
      return
    }
    // Co giãn theo VECTƠ chứ không gán thẳng z: giữ nguyên hướng nhìn người
    // dùng đã xoay tới, chỉ đổi khoảng cách.
    camera.position.multiplyScalar(next / currentDistance)
  })

  return null
}
