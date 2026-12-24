import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { motion, mulberry32 } from '../motion'

const vertexShader = /* glsl */ `
uniform float uTime;
uniform float uPower;
attribute float aSeed;
varying float vFade;
varying float vTwinkle;

void main() {
  vec3 p = position;
  float d = length(p.xz);
  float wave =
    sin(d * 0.28 - uTime * 0.7) * 0.55 +
    sin(p.x * 0.16 + uTime * 0.45) * 0.24 +
    sin(p.z * 0.21 - uTime * 0.38) * 0.2;
  p.y += wave * smoothstep(50.0, 3.0, d);

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = min(11.0, (1.1 + aSeed * 2.0) * (140.0 / max(1.0, -mv.z)));

  vFade = smoothstep(54.0, 5.0, d);
  vTwinkle = 0.55 + 0.45 * sin(uTime * 1.6 + aSeed * 44.0);
}
`

const fragmentShader = /* glsl */ `
uniform float uPower;
varying float vFade;
varying float vTwinkle;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.02, length(c));
  vec3 col = mix(vec3(0.16, 0.42, 0.43), vec3(0.72, 0.95, 0.95), vTwinkle);
  float level = (0.07 + uPower * 0.5) * a * vFade * (0.4 + vTwinkle * 0.7);
  gl_FragColor = vec4(col * level, level);
}
`

export function UndulatingGround({ count = 15000 }: { count?: number }) {
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    const pos = new Float32Array(count * 3)
    const seed = new Float32Array(count)
    const rand = mulberry32(0x60a4d)
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2
      const r = Math.pow(rand(), 0.62) * 56
      pos[i * 3] = Math.cos(a) * r
      pos[i * 3 + 1] = -0.55 + (rand() - 0.5) * 0.25
      pos[i * 3 + 2] = Math.sin(a) * r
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
        },
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  )

  useEffect(() => {
    return () => {
      geometry.dispose()
      material.dispose()
    }
  }, [geometry, material])

  useFrame(({ clock }) => {
    material.uniforms.uTime.value = clock.elapsedTime
    material.uniforms.uPower.value = motion.power
  })

  return <points geometry={geometry} material={material} frustumCulled={false} />
}
