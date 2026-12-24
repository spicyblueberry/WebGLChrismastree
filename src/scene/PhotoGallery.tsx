import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { makePhotoTexture } from '../lib/procedural'
import { clamp01, damp, motion, signals, type PhotosItem } from '../motion'

const CENTER_Y = 4.6
const FRAME_COLOR = '#c9a35f'

interface Item {
  group: THREE.Group
  frameMat: THREE.MeshStandardMaterial | null
  photoMat: THREE.MeshBasicMaterial | null
  index: number
  focused: boolean
  returning: boolean
  fade: number
}

interface Slot {
  position: THREE.Vector3
}

/* ------------------------------------------------------------------ */

function PhotoCard({
  photo,
  index,
  position,
  dims,
  register,
  unregister,
}: {
  photo: PhotosItem
  index: number
  position: THREE.Vector3
  dims: { w: number; h: number }
  register: (index: number, item: Item) => void
  unregister: (index: number) => void
}) {
  const group = useRef<THREE.Group>(null!)
  const frameMat = useRef<THREE.MeshStandardMaterial>(null!)
  const photoMat = useRef<THREE.MeshBasicMaterial>(null!)

  const texture = useMemo(() => {
    if (photo.src) {
      const tex = new THREE.TextureLoader().load(photo.src)
      tex.colorSpace = THREE.SRGBColorSpace
      tex.anisotropy = 4
      return tex
    }
    return makePhotoTexture(photo.seed)
  }, [photo.src, photo.seed])

  useEffect(() => () => texture.dispose(), [texture])

  useEffect(() => {
    // ACES darkens midtones: lift the photo a little, keep peak below Bloom threshold
    photoMat.current?.color.setScalar(1.18)
  }, [])

  useEffect(() => {
    const item: Item = {
      group: group.current,
      frameMat: frameMat.current,
      photoMat: photoMat.current,
      index,
      focused: false,
      returning: false,
      fade: 0,
    }
    register(index, item)
    return () => unregister(index)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index])

  return (
    <group ref={group} position={position.toArray()} visible={false}>
      <mesh position={[0, 0, -0.018]}>
        <planeGeometry args={[dims.w + 0.12, dims.h + 0.12]} />
        <meshStandardMaterial
          ref={frameMat}
          color={FRAME_COLOR}
          metalness={1}
          roughness={0.26}
          emissive={new THREE.Color('#f2dcb0')}
          emissiveIntensity={0.12}
          envMapIntensity={1.8}
          transparent
        />
      </mesh>
      <mesh>
        <planeGeometry args={[dims.w, dims.h]} />
        <meshBasicMaterial ref={photoMat} map={texture} toneMapped={false} />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------------ */

export function PhotoGallery({
  photos,
  galleryRef,
  anchorRef,
  focused,
}: {
  photos: PhotosItem[]
  galleryRef: RefObject<THREE.Group | null>
  anchorRef: RefObject<THREE.Group | null>
  focused: number | null
}) {
  const { camera } = useThree()
  const items = useRef<Array<Item | undefined>>([])
  const prevFocus = useRef<number>(-1)

  const layout = useMemo<Slot[]>(() => {
    const n = Math.max(1, photos.length)
    return Array.from({ length: n }, (_, i) => {
      const t = n <= 1 ? 0.4 : i / (n - 1)
      const angle = t * Math.PI * 2 * 1.3 + 0.55
      const radius = 6.3 + t * 5.0
      const y = CENTER_Y + Math.sin(t * Math.PI * 1.75 + 0.35) * 3.5
      return {
        position: new THREE.Vector3(
          Math.cos(angle) * radius,
          y,
          Math.sin(angle) * radius,
        ),
      }
    })
  }, [photos.length])

  const dims = useMemo(
    () =>
      photos.map((p) => {
        const maxW = 1.95
        const maxH = 2.4
        const aspect = p.aspect && p.aspect > 0 ? p.aspect : 0.8
        let w = maxW
        let h = maxW / aspect
        if (h > maxH) {
          h = maxH
          w = maxH * aspect
        }
        return { w, h }
      }),
    [photos],
  )

  const register = useCallback((index: number, item: Item) => {
    items.current[index] = item
  }, [])
  const unregister = useCallback((index: number) => {
    items.current[index] = undefined
  }, [])

  const tmpV = useMemo(() => new THREE.Vector3(), [])
  const camFwd = useMemo(() => new THREE.Vector3(), [])
  const camQuat = useMemo(() => new THREE.Quaternion(), [])
  const tmpQuat = useMemo(() => new THREE.Quaternion(), [])
  const invMat = useMemo(() => new THREE.Matrix4(), [])
  const parentQuat0 = useMemo(() => new THREE.Quaternion(), [])

  /** 把一张照片直接摆到镜头正前方 4.1m 处（世界坐标换算成父级局部坐标） */
  const placeAtLens = useCallback(
    (g: THREE.Group) => {
      camera.getWorldDirection(camFwd)
      camera.getWorldQuaternion(camQuat)
      tmpV.copy(camera.position).addScaledVector(camFwd, 5.2)
      const p = g.parent
      if (p) {
        p.updateWorldMatrix(true, false)
        invMat.copy(p.matrixWorld).invert()
        tmpV.applyMatrix4(invMat)
        p.getWorldQuaternion(parentQuat0)
        parentQuat0.invert()
        tmpQuat.copy(parentQuat0).multiply(camQuat)
      } else {
        tmpQuat.copy(camQuat)
      }
      g.position.copy(tmpV)
      g.quaternion.copy(tmpQuat)
      g.visible = true
    },
    [camera, tmpV, camFwd, camQuat, tmpQuat, invMat, parentQuat0],
  )

  /* ---------------- grab: keep the card in the gallery, drive it to the lens every frame ---------------- */
  useEffect(() => {
    const prev = prevFocus.current
    if (prev === focused) return

    if (prev >= 0) {
      const item = items.current[prev]
      if (item) {
        item.focused = false
        item.returning = true
      }
    }

    if (focused != null && focused >= 0) {
      const item = items.current[focused]
      if (item) {
        item.focused = true
        item.returning = false
        /* 立即吸附到镜头前，低帧率下也不会“慢慢飘过来” */
        placeAtLens(item.group)
      }
    }

    prevFocus.current = focused == null ? -1 : focused
  }, [focused, photos.length, placeAtLens])

  useEffect(() => {
    motion.focus = focused == null ? -1 : focused
  }, [focused])

  /* ---------------- per frame: visibility / billboard / hover ---------------- */
  useEffect(() => {
    ;(window as unknown as { __KT_PHOTOS?: () => unknown }).__KT_PHOTOS = () =>
      items.current.map((it, i) =>
        it
          ? {
              i,
              visible: it.group.visible,
              focused: it.focused,
              returning: it.returning,
              fade: +it.fade.toFixed(2),
              op: it.photoMat ? +it.photoMat.opacity.toFixed(2) : null,
              em: it.frameMat ? +it.frameMat.emissiveIntensity.toFixed(2) : null,
              side: it.photoMat?.side,
              tex: it.photoMat?.map
                ? [(it.photoMat.map.image as HTMLImageElement | undefined)?.width ?? 0,
                   (it.photoMat.map.image as HTMLImageElement | undefined)?.height ?? 0]
                : null,
              pos: it.group.position.toArray().map((n) => +n.toFixed(2)),
              world: it.group.getWorldPosition(new THREE.Vector3()).toArray().map((n) => +n.toFixed(2)),
              ndc: it.group
                .getWorldPosition(new THREE.Vector3())
                .project(camera)
                .toArray()
                .map((n) => +n.toFixed(3)),
              parent: it.group.parent ? (it.group.parent as THREE.Object3D).type : 'none',
              anchorWorld: anchorRef.current
                ? anchorRef.current.getWorldPosition(new THREE.Vector3()).toArray().map((n) => +n.toFixed(2))
                : null,
              cam: camera.position.toArray().map((n) => +n.toFixed(2)),
              scale: +it.group.scale.x.toFixed(2),
            }
          : null,
      )
  }, [])

  const tmpW = useMemo(() => new THREE.Vector3(), [])
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const parentQuat = useMemo(() => new THREE.Quaternion(), [])
  const ndc = useMemo(() => new THREE.Vector3(), [])
  const zero = useMemo(() => new THREE.Vector3(0, 0, 0), [])
  const identity = useMemo(() => new THREE.Quaternion(), [])

  useFrame((state, dt) => {
    const d = Math.min(dt, 0.05)
    const morph = motion.morph
    const hasFocus = focused != null && focused >= 0
    let best = -1
    let bestDist = 0.013

    const ndcX = signals.x * 2 - 1
    const ndcY = 1 - signals.y * 2

    for (let i = 0; i < photos.length; i++) {
      const item = items.current[i]
      if (!item) continue
      const g = item.group
      const slot = layout[i]?.position ?? zero

      if (item.focused) {
        /* 抓在手里的照片：每帧锁定在镜头正前方，又大又稳 */
        placeAtLens(g)
        g.scale.setScalar(damp(g.scale.x, 1, 5, d))
        item.fade = 1
      } else if (item.returning) {
        g.visible = true
        g.position.lerp(slot, 1 - Math.exp(-5 * d))
        g.quaternion.slerp(identity, 1 - Math.exp(-5 * d))
        g.scale.setScalar(damp(g.scale.x, 1, 5, d))
        item.fade = 1
        if (g.position.distanceTo(slot) < 0.03) item.returning = false
      } else {
        const appear = clamp01((morph - 0.04 - i * 0.012) / 0.62)
        const eased = appear * appear * (3 - 2 * appear)
        item.fade = eased
        g.visible = eased > 0.005
        if (!g.visible) continue

        g.position.lerpVectors(tmpV.set(0, CENTER_Y, 0), slot, eased)
        g.position.y += Math.sin(state.clock.elapsedTime * 0.6 + i) * 0.05 * eased

        /* billboard around Y only, so every photo faces the lens */
        tmpW.copy(g.position).applyMatrix4(g.parent!.matrixWorld)
        dummy.position.copy(tmpW)
        dummy.lookAt(camera.position)
        g.parent!.getWorldQuaternion(parentQuat)
        g.quaternion.copy(parentQuat.invert().multiply(dummy.quaternion))
        g.rotateZ(Math.sin(i * 1.7) * 0.05)

        const hovered = !hasFocus && motion.hover === i
        const targetScale = eased * (hovered ? 1.09 : 1)
        g.scale.setScalar(damp(g.scale.x || targetScale, targetScale, 9, d))

        if (!hasFocus && morph > 0.62 && signals.active) {
          ndc.copy(tmpW).project(camera)
          if (ndc.z < 1) {
            const dx = ndc.x - ndcX
            const dy = ndc.y - ndcY
            const dist2 = dx * dx + dy * dy
            if (dist2 < bestDist) {
              bestDist = dist2
              best = i
            }
          }
        }
      }

      if (item.frameMat) {
        const lit = item.focused || motion.hover === i
        item.frameMat.emissiveIntensity = damp(item.frameMat.emissiveIntensity, lit ? 1.6 : 0.12, 6, d)
      }
      if (item.photoMat) {
        /* 不透明材质不能靠 opacity 淡出：改成调 color 亮度，照片永远看得见 */
        const dim = hasFocus && !item.focused ? 0.16 : 1
        const target = 1.18 * dim * (item.fade > 0.5 ? 1 : item.fade)
        const v = damp(item.photoMat.color.r || 1, target, 6, d)
        item.photoMat.color.setScalar(v)
      }
    }

    motion.hover = best
  })

  return (
    <group ref={galleryRef}>
      {photos.map((photo, i) => (
        <PhotoCard
          key={photo.id}
          photo={photo}
          index={i}
          position={layout[i]?.position ?? zero}
          dims={dims[i] ?? { w: 1.45, h: 1.85 }}
          register={register}
          unregister={unregister}
        />
      ))}
    </group>
  )
}
