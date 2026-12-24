import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode, type BloomEffect } from 'postprocessing'
import { motion } from '../motion'

/**
 * Bloom 阈值 1.1 是整场的核心：
 * 普通照片亮度 ≤ 1.0 → 完全不泛光；
 * 高亮粒子 emissive > 2 → 唯美的辉光。
 * 渲染器关闭内置 tone mapping，由 ToneMapping 在最后统一处理，
 * 因此 Bloom 看到的是真正的线性 HDR 数据。
 */
export function Effects() {
  const bloom = useRef<BloomEffect | null>(null)

  useFrame(() => {
    if (!bloom.current) return
    const target =
      0.05 + motion.power * 0.72 + motion.surge * 1.9 + (motion.focus >= 0 ? -0.3 : 0)
    bloom.current.intensity += (target - bloom.current.intensity) * 0.08
  })

  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <Bloom
        ref={bloom}
        mipmapBlur
        intensity={0.08}
        luminanceThreshold={1.1}
        luminanceSmoothing={0.26}
        radius={0.62}
        levels={6}
      />
      <Vignette offset={0.22} darkness={0.8} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  )
}
