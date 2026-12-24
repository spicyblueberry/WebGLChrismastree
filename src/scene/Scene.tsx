import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Preload } from '@react-three/drei'
import * as THREE from 'three'
import { makeSoftSprite } from '../lib/procedural'
import { damp, motion, signals, type PhotosItem } from '../motion'
import { CameraRig } from './CameraRig'
import { Effects } from './Effects'
import { StudioEnvironment } from './Environment'
import { UndulatingGround } from './Ground'
import { MagicTree } from './MagicTree'
import { Ornaments } from './Ornaments'
import { PhotoGallery } from './PhotoGallery'
import { PullCord } from './PullCord'
import { Ribbons } from './Ribbons'
import { Snow } from './Snow'

interface SceneProps {
  photos: PhotosItem[]
  focused: number | null
  powered: boolean
  onIgnite: () => void
}

export function Scene({ photos, focused, powered, onIgnite }: SceneProps) {
  const world = useRef<THREE.Group>(null!)
  const gallery = useRef<THREE.Group>(null!)
  const anchor = useRef<THREE.Group>(null!)
  const glowSprite = useRef<THREE.Sprite>(null!)
  const { camera } = useThree()
  const glow = useMemo(() => makeSoftSprite(128), [])

  useEffect(() => () => glow.dispose(), [glow])

  /* 把“照片展示位”挂到相机上：抓取后照片跟着镜头走，父级旋转再也影响不到它 */
  useEffect(() => {
    const a = anchor.current
    if (!a) return
    a.position.set(0, 0.1, -3.9)
    camera.add(a)
    return () => {
      camera.remove(a)
    }
  }, [camera])

  useFrame((state, delta) => {
    const d = Math.min(delta, 0.05)

    motion.power = damp(motion.power, motion.powerTarget, 2.2, d)
    motion.morph = damp(motion.morph, motion.morphTarget, 1.5, d)
    motion.surge = Math.max(0, motion.surge - d * 0.42)

    /* 指向手势 → 旋转惯性 */
    if (signals.active && signals.pointing) motion.rotationVel += signals.dx * 2.6
    motion.rotationVel *= Math.exp(-2.5 * d)
    motion.rotation += motion.rotationVel * d + d * 0.025 * motion.power
    if (world.current) world.current.rotation.y = motion.rotation

    if (glowSprite.current) {
      const mat = glowSprite.current.material as THREE.SpriteMaterial
      const target = motion.focus >= 0 ? 0.55 : 0
      mat.opacity = damp(mat.opacity, target, 4, d)
      glowSprite.current.visible = mat.opacity > 0.01
    }
  })

  return (
    <>
      <color attach="background" args={['#010102']} />
      <fog attach="fog" args={['#010203', 46, 120]} />

      <StudioEnvironment />

      <group ref={world}>
        <MagicTree />
        <Ribbons />
        <Ornaments />
        <PhotoGallery photos={photos} galleryRef={gallery} anchorRef={anchor} focused={focused} />
      </group>

      <UndulatingGround />
      <Snow />

      <PullCord powered={powered} onIgnite={onIgnite} />

      <group ref={anchor}>
        <sprite ref={glowSprite} position={[0, 0, -1.2]} scale={[7.4, 7.4, 1]}>
          <spriteMaterial
            map={glow}
            color="#1d5b58"
            transparent
            opacity={0}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </sprite>
      </group>

      <CameraRig />
      <Effects />
      <Preload all />
    </>
  )
}
