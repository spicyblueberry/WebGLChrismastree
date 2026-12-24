import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { createStudioEnvironment } from '../lib/environment'

/**
 * 程序化 HDR 环境 + 三点布光。
 * 没有环境贴图，金属材质只会是死黑；这里用 PMREM 现场烘焙一张，
 * 保证离线、无外链、且色调完全可控。
 */
export function StudioEnvironment() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)

  const target = useMemo(() => createStudioEnvironment(gl), [gl])

  useEffect(() => {
    scene.environment = target.texture
    scene.environmentIntensity = 0.9
    return () => {
      scene.environment = null
      target.dispose()
    }
  }, [scene, target])

  return (
    <>
      <ambientLight intensity={0.22} color="#9fe4dd" />
      <directionalLight position={[9, 15, 7]} intensity={1.35} color="#fff1d8" />
      <directionalLight position={[-11, 7, -9]} intensity={0.85} color="#7fd8d4" />
      <pointLight position={[0, 10.5, 0]} intensity={26} distance={26} decay={2} color="#81d8d0" />
      <pointLight position={[0, 1.2, 0]} intensity={12} distance={14} decay={2} color="#d9b878" />
    </>
  )
}
