import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { makeSoftSprite } from '../lib/procedural'
import { clamp01, damp, motion, signals } from '../motion'

const ANCHOR_Y = 13.05
const REST_Y = 10.55
const MAX_PULL = 1.55

/**
 * 物理拉绳灯：
 * 握拳向下拖拽 → 弹簧-阻尼系统跟随 → 超过阈值点亮整棵树。
 */
export function PullCord({ powered, onIgnite }: { powered: boolean; onIgnite: () => void }) {
  const handle = useRef<THREE.Group>(null!)
  const rope = useRef<THREE.Mesh>(null!)
  const crystal = useRef<THREE.MeshStandardMaterial>(null!)
  const halo = useRef<THREE.PointLight>(null!)
  const ring = useRef<THREE.Mesh>(null!)
  const sprite = useRef<THREE.Sprite>(null!)
  const physics = useRef({ y: REST_Y, v: 0, fired: false })

  const glow = useMemo(() => makeSoftSprite(), [])

  useEffect(() => () => glow.dispose(), [glow])

  useEffect(() => {
    if (!powered) {
      physics.current.fired = false
      physics.current.v = -1.2
    }
  }, [powered])

  useFrame((state, delta) => {
    const d = Math.min(delta, 0.04)
    const t = state.clock.elapsedTime
    const s = physics.current

    const handPull = signals.active && signals.fist ? clamp01(signals.pull) : 0
    motion.pull = damp(motion.pull, handPull, 9, d)

    const targetY = REST_Y - motion.pull * MAX_PULL
    const k = 95
    const c = 13
    s.v += (-(s.y - targetY) * k - s.v * c) * d
    s.y += s.v * d
    if (s.y > REST_Y + 0.16) {
      s.y = REST_Y + 0.16
      s.v = Math.min(s.v, 0)
    }

    if (handle.current) handle.current.position.y = s.y
    if (rope.current) {
      const len = Math.max(0.05, ANCHOR_Y - s.y)
      rope.current.scale.y = len
      rope.current.position.y = ANCHOR_Y - len / 2
    }

    if (!powered && motion.pull > 0.78 && !s.fired) {
      s.fired = true
      onIgnite()
    }

    if (crystal.current) {
      crystal.current.emissiveIntensity = powered
        ? 2.6 + Math.sin(t * 1.6) * 0.35
        : 1.35 + Math.sin(t * 2.4) * 0.5
    }
    if (halo.current) {
      halo.current.intensity = powered ? 5 : 10 + Math.sin(t * 2.1) * 2.2
    }
    if (ring.current) {
      const on = powered ? 0 : 1
      const pulse = 1 + Math.sin(t * 2.2) * 0.06
      ring.current.scale.setScalar(pulse)
      ;(ring.current.material as THREE.MeshBasicMaterial).opacity = on * (0.28 + 0.16 * Math.sin(t * 2.2))
    }
    if (sprite.current) {
      const mat = sprite.current.material as THREE.SpriteMaterial
      mat.opacity = powered ? 0.32 : 0.5 + Math.sin(t * 2) * 0.12
    }
  })

  return (
    <group>
      {/* 绳 */}
      <mesh ref={rope} position={[0, ANCHOR_Y - 1.2, 0]}>
        <cylinderGeometry args={[0.011, 0.011, 1, 6]} />
        <meshStandardMaterial color="#efe6d6" metalness={0.5} roughness={0.42} envMapIntensity={1.2} />
      </mesh>

      {/* 拉手 */}
      <group ref={handle} position={[0, REST_Y, 0]}>
        <mesh>
          <octahedronGeometry args={[0.19, 0]} />
          <meshStandardMaterial
            ref={crystal}
            color="#e6fffb"
            emissive="#81d8d0"
            emissiveIntensity={1.5}
            metalness={0.35}
            roughness={0.05}
            envMapIntensity={2.4}
          />
        </mesh>

        <mesh position={[0, 0.24, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.075, 0.017, 8, 24]} />
          <meshStandardMaterial color="#e8c98d" metalness={1} roughness={0.18} envMapIntensity={2} />
        </mesh>

        {/* 提示光圈 */}
        <mesh ref={ring} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.34, 0.36, 48]} />
          <meshBasicMaterial color="#81d8d0" transparent opacity={0.35} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>

        <sprite ref={sprite} scale={[1.25, 1.25, 1]}>
          <spriteMaterial
            map={glow}
            color="#8ff0e6"
            transparent
            opacity={0.35}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </sprite>

        <pointLight ref={halo} color="#8ff0e6" intensity={10} distance={16} decay={2} />

        {/* 点击热区（鼠标模式） */}
        <mesh onClick={onIgnite}>
          <sphereGeometry args={[0.55, 12, 12]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>
    </group>
  )
}
