import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { makeSnowTexture } from '../lib/procedural'
import { motion, mulberry32 } from '../motion'

const vertexShader = /* glsl */ `
uniform float uTime;
uniform float uPower;
attribute float aSeed;
varying float vFade;

void main() {
  vec3 p = position;
  float speed = 0.55 + aSeed * 1.5;
  p.y = mod(p.y - uTime * speed, 36.0);
  p.x += sin(uTime * 0.3 + aSeed * 23.0) * 1.9;
  p.z += cos(uTime * 0.24 + aSeed * 17.0) * 1.9;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = min(14.0, (3.0 + aSeed * 8.0) * (38.0 / max(2.0, -mv.z)));

  float dist = length(p.xz);
  vFade = (0.06 + aSeed * 0.32) * (0.35 + 0.65 * uPower) * smoothstep(46.0, 18.0, dist);
}
`

const fragmentShader = /* glsl */ `
uniform sampler2D uMap;
varying float vFade;

void main() {
  vec4 tex = texture2D(uMap, gl_PointCoord);
  vec3 col = vec3(0.82, 0.97, 1.0) * (0.7 + tex.a);
  gl_FragColor = vec4(col * tex.a * vFade, tex.a * vFade);
}
`

export function Snow({ count = 2600 }: { count?: number }) {
  const texture = useMemo(() => makeSnowTexture(), [])

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    const pos = new Float32Array(count * 3)
    const seed = new Float32Array(count)
    const rand = mulberry32(0x570a1)
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rand() - 0.5) * 72
      pos[i * 3 + 1] = rand() * 36
      pos[i * 3 + 2] = (rand() - 0.5) * 72
      seed[i] = rand()
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    return geo
  }, [count])

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uPower: { value: 0 },
          uMap: { value: texture },
        },
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [texture],
  )

  useEffect(() => {
    return () => {
      geometry.dispose()
      material.dispose()
      texture.dispose()
    }
  }, [geometry, material, texture])

  useFrame(({ clock }) => {
    material.uniforms.uTime.value = clock.elapsedTime
    material.uniforms.uPower.value = motion.power
  })

  return <points geometry={geometry} material={material} frustumCulled={false} />
}
