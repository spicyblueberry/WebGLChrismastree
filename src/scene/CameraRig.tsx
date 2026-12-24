import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { damp, motion, signals } from '../motion'

/**
 * 相机：呼吸般的缓慢漂移 + 朝向随形态变化。
 * 熄灯时离得远、仰视；点亮后靠近；进入星系后拉远抬高。
 */
export function CameraRig() {
  const { camera } = useThree()
  const look = useRef(new THREE.Vector3(0, 4.6, 0))
  const pos = useMemo(() => new THREE.Vector3(0, 8.4, 26.5), [])
  const target = useMemo(() => new THREE.Vector3(0, 4.6, 0), [])

  useFrame((state, delta) => {
    const d = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const power = motion.power
    const morph = motion.morph

    const baseZ = 21.6 - power * 1.2 + morph * 6.4
    const baseY = 7.4 + morph * 12.4 + Math.sin(t * 0.24) * 0.3
    const handX = signals.active ? (signals.x - 0.5) * 2.6 : 0
    const handY = signals.active ? (signals.y - 0.5) * 1.4 : 0
    const baseX = Math.sin(t * 0.12) * 1.8 + handX

    pos.set(baseX, baseY - handY * 0.4, baseZ)

    camera.position.x = damp(camera.position.x, pos.x, 2.2, d)
    camera.position.y = damp(camera.position.y, pos.y, 2.2, d)
    camera.position.z = damp(camera.position.z, pos.z, 2.2, d)

    target.set(0, 4.6 + morph * 0.4 + handY * 0.25, 0)
    look.current.lerp(target, 1 - Math.exp(-3 * d))
    camera.lookAt(look.current)
    camera.rotation.z = Math.sin(t * 0.1) * 0.009
  })

  return null
}
