import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { motion } from '../motion'

type Kind = 'apple' | 'gold' | 'miniTree' | 'diamond'

interface Def {
  kind: Kind
  radius: number
  height: number
  phase: number
  speed: number
  scale: number
}

const DEFS: Def[] = [
  { kind: 'apple', radius: 5.6, height: 2.4, phase: 0.2, speed: 0.16, scale: 1.0 },
  { kind: 'gold', radius: 6.4, height: 6.6, phase: 1.4, speed: 0.12, scale: 0.9 },
  { kind: 'miniTree', radius: 5.0, height: 8.4, phase: 2.6, speed: 0.2, scale: 1.05 },
  { kind: 'diamond', radius: 6.9, height: 4.6, phase: 3.5, speed: 0.14, scale: 0.85 },
  { kind: 'gold', radius: 5.2, height: 0.9, phase: 4.4, speed: 0.18, scale: 1.1 },
  { kind: 'apple', radius: 7.4, height: 9.4, phase: 5.2, speed: 0.1, scale: 0.8 },
  { kind: 'diamond', radius: 4.4, height: 5.4, phase: 0.9, speed: 0.22, scale: 0.7 },
  { kind: 'gold', radius: 7.8, height: 1.8, phase: 3.1, speed: 0.13, scale: 0.75 },
  { kind: 'miniTree', radius: 7.0, height: 11.1, phase: 5.9, speed: 0.15, scale: 0.72 },
]

function OrnamentShape({ kind }: { kind: Kind }) {
  const gold = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#e8c98d'),
        metalness: 1,
        roughness: 0.15,
        envMapIntensity: 2.4,
        emissive: new THREE.Color('#4a3313'),
        emissiveIntensity: 0.5,
      }),
    [],
  )

  const crystal = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#e9fffd'),
        metalness: 0.82,
        roughness: 0.07,
        envMapIntensity: 3.1,
        emissive: new THREE.Color('#2f8f8a'),
        emissiveIntensity: 0.4,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
      }),
    [],
  )

  const teal = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#79d6d2'),
        metalness: 0.72,
        roughness: 0.16,
        envMapIntensity: 2.2,
        emissive: new THREE.Color('#1e5959'),
        emissiveIntensity: 0.9,
      }),
    [],
  )

  const crystalGlow = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#c9fff9').multiplyScalar(1.4),
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  )

  useEffect(
    () => () => {
      gold.dispose()
      crystal.dispose()
      teal.dispose()
      crystalGlow.dispose()
    },
    [gold, crystal, teal, crystalGlow],
  )

  switch (kind) {
    case 'apple':
      return (
        <group>
          <mesh material={crystal} castShadow={false}>
            <sphereGeometry args={[0.42, 32, 24]} />
          </mesh>
          <mesh material={gold} position={[0, 0.46, 0]}>
            <cylinderGeometry args={[0.022, 0.03, 0.22, 8]} />
          </mesh>
          <mesh material={teal} position={[0.11, 0.5, 0]} rotation={[0.5, 0, 0.6]} scale={[0.16, 0.05, 0.1]}>
            <sphereGeometry args={[1, 12, 8]} />
          </mesh>
        </group>
      )

    case 'gold':
      return (
        <group>
          <mesh material={gold}>
            <sphereGeometry args={[0.36, 32, 24]} />
          </mesh>
          <mesh material={gold} position={[0, 0.38, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.09, 0.022, 8, 24]} />
          </mesh>
        </group>
      )

    case 'miniTree':
      return (
        <group>
          <mesh material={gold} position={[0, -0.4, 0]}>
            <cylinderGeometry args={[0.05, 0.06, 0.3, 8]} />
          </mesh>
          <mesh material={teal} position={[0, -0.08, 0]}>
            <coneGeometry args={[0.34, 0.44, 7]} />
          </mesh>
          <mesh material={teal} position={[0, 0.24, 0]}>
            <coneGeometry args={[0.25, 0.38, 7]} />
          </mesh>
          <mesh material={teal} position={[0, 0.5, 0]}>
            <coneGeometry args={[0.16, 0.3, 7]} />
          </mesh>
          <mesh material={crystalGlow} position={[0, 0.72, 0]} scale={0.09}>
            <octahedronGeometry args={[1, 0]} />
          </mesh>
        </group>
      )

    case 'diamond':
      return (
        <group>
          <mesh material={crystal} scale={[1, 1.35, 1]}>
            <octahedronGeometry args={[0.3, 0]} />
          </mesh>
          <mesh material={gold} position={[0, 0.44, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.07, 0.018, 8, 20]} />
          </mesh>
        </group>
      )
  }
}

export function Ornaments() {
  const groups = useRef<Array<THREE.Group | null>>([])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const morph = motion.morph
    const power = motion.power

    DEFS.forEach((def, i) => {
      const group = groups.current[i]
      if (!group) return
      const angle = def.phase + t * def.speed * (1 + morph * 1.6)
      const radius = def.radius * (1 - morph * 0.42) + morph * 4.2
      const y =
        def.height * (1 - morph * 0.42) +
        Math.sin(t * 0.7 + def.phase) * 0.3 +
        morph * 0.4

      group.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
      group.rotation.y = t * 0.5 + def.phase
      group.rotation.x = Math.sin(t * 0.4 + def.phase) * 0.12
      group.scale.setScalar(def.scale * (0.55 + power * 0.55))
    })
  })

  return (
    <group>
      {DEFS.map((def, i) => (
        <group
          key={i}
          ref={(el) => {
            groups.current[i] = el
          }}
          scale={def.scale}
        >
          <OrnamentShape kind={def.kind} />
        </group>
      ))}
    </group>
  )
}
