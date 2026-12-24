import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { COLORS } from '../lib/environment'
import { motion, mulberry32, gaussian } from '../motion'

const H = 9.2
const CENTER_Y = H * 0.5

const METALS: Array<[number, number, number]> = [
  COLORS.champagne,
  COLORS.gold,
  COLORS.champagne,
  COLORS.tiffanyBright,
  COLORS.warmWhite,
]

function buildGeometry(count: number) {
  const geo = new THREE.OctahedronGeometry(1, 0)

  const aTree = new Float32Array(count * 3)
  const aGalaxy = new Float32Array(count * 3)
  const aTanT = new Float32Array(count * 3)
  const aTanG = new Float32Array(count * 3)
  const aColor = new Float32Array(count * 3)
  const aThick = new Float32Array(count)
  const aLen = new Float32Array(count)
  const aSeed = new Float32Array(count)

  const rand = mulberry32(0x0b1bb0)
  const ARMS = 3

  const helix = (t: number, arm: number) => {
    const angle = t * Math.PI * 2 * 3.3 + (arm * Math.PI * 2) / ARMS
    const radius = 3.2 * Math.pow(1 - t, 1.12) * 1.04 + 0.12
    const braid = 0.04 * Math.sin(t * 54 + arm * 2.1)
    return new THREE.Vector3(
      Math.cos(angle) * (radius + braid),
      t * H * 1.01,
      Math.sin(angle) * (radius + braid),
    )
  }

  const tmpA = new THREE.Vector3()
  const tmpB = new THREE.Vector3()

  for (let i = 0; i < count; i++) {
    const i3 = i * 3
    const arm = i % ARMS
    const t = Math.min(0.999, (i + rand()) / count)
    const p = helix(t, arm)

    tmpA.copy(helix(Math.max(0, t - 0.002), arm))
    tmpB.copy(helix(Math.min(1, t + 0.002), arm))
    const tangent = tmpB.sub(tmpA).normalize()

    aTree[i3] = p.x
    aTree[i3 + 1] = p.y
    aTree[i3 + 2] = p.z
    aTanT[i3] = tangent.x
    aTanT[i3 + 1] = tangent.y
    aTanT[i3 + 2] = tangent.z

    /* 星系里：变成围绕核心的细碎金属光弧 */
    const rr = 3.1 + Math.pow(rand(), 0.72) * 11.4
    const theta = rr * 0.62 + arm * ((Math.PI * 2) / ARMS) + gaussian(rand) * 0.55
    aGalaxy[i3] = Math.cos(theta) * rr
    aGalaxy[i3 + 1] = CENTER_Y + gaussian(rand) * 0.55
    aGalaxy[i3 + 2] = Math.sin(theta) * rr

    const gt = new THREE.Vector3(-Math.sin(theta), 0, Math.cos(theta)).normalize()
    aTanG[i3] = gt.x
    aTanG[i3 + 1] = gt.y
    aTanG[i3 + 2] = gt.z

    const metal = METALS[Math.floor(rand() * METALS.length)]
    aColor[i3] = metal[0]
    aColor[i3 + 1] = metal[1]
    aColor[i3 + 2] = metal[2]

    aThick[i] = 0.012 + rand() * 0.022
    aLen[i] = 0.09 + Math.pow(rand(), 2.0) * 0.22
    aSeed[i] = rand()
  }

  geo.setAttribute('aTree', new THREE.InstancedBufferAttribute(aTree, 3))
  geo.setAttribute('aGalaxy', new THREE.InstancedBufferAttribute(aGalaxy, 3))
  geo.setAttribute('aTanT', new THREE.InstancedBufferAttribute(aTanT, 3))
  geo.setAttribute('aTanG', new THREE.InstancedBufferAttribute(aTanG, 3))
  geo.setAttribute('aColor', new THREE.InstancedBufferAttribute(aColor, 3))
  geo.setAttribute('aThick', new THREE.InstancedBufferAttribute(aThick, 1))
  geo.setAttribute('aLen', new THREE.InstancedBufferAttribute(aLen, 1))
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(aSeed, 1))
  return geo
}

const vertexShader = /* glsl */ `
uniform float uTime;
uniform float uMorph;
uniform float uPower;
uniform float uSurge;

attribute vec3  aTree;
attribute vec3  aGalaxy;
attribute vec3  aTanT;
attribute vec3  aTanG;
attribute vec3  aColor;
attribute float aThick;
attribute float aLen;
attribute float aSeed;

varying vec3 vColor;
varying vec3 vNormalW;
varying vec3 vWorld;

mat3 basisFrom(vec3 t) {
  vec3 up = abs(t.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 n = normalize(cross(t, up));
  vec3 b = cross(t, n);
  return mat3(n, t, b);
}

void main() {
  float m = clamp(uMorph, 0.0, 1.0);
  float e = m * m * (3.0 - 2.0 * m);
  float burst = sin(e * 3.14159265);

  vec3 tree = aTree;
  vec3 gal = aGalaxy;
  float ang = uTime * 0.05 + e * 0.95;
  float ca = cos(ang), sa = sin(ang);
  gal.xz = vec2(ca * gal.x - sa * gal.z, sa * gal.x + ca * gal.z);

  vec3 dir = normalize(gal - tree + vec3(0.0001));
  vec3 pos = mix(tree, gal, e) + dir * burst * (1.4 + aSeed * 3.8);

  vec3 tanTree = normalize(aTanT);
  vec3 tanGal = normalize(aTanG);
  vec3 tangent = normalize(mix(tanTree, tanGal, e));

  /* 沿丝带流动的微光 */
  pos += tangent * sin(uTime * 1.15 + aSeed * 34.0) * 0.05;

  mat3 basis = basisFrom(tangent);
  vec3 local = basis * (position * vec3(aThick, aLen, aThick));

  vec4 mv = modelViewMatrix * vec4(pos + local, 1.0);
  gl_Position = projectionMatrix * mv;

  vNormalW = normalize(mat3(modelMatrix) * (basis * normal));

  vec4 world = modelMatrix * vec4(pos + local, 1.0);
  vWorld = world.xyz;

  vec3 base = aColor;
  float spar = 0.6 + 0.4 * sin(uTime * 3.0 + aSeed * 51.0);
  vColor = base * (0.25 + uPower * (0.55 + spar * 0.35)) + vec3(uSurge * 0.24);
}
`

const fragmentShader = /* glsl */ `
varying vec3 vColor;
varying vec3 vNormalW;
varying vec3 vWorld;

vec3 envColor(vec3 r) {
  float up = smoothstep(-0.6, 1.0, r.y);
  vec3 base = mix(vec3(0.008, 0.022, 0.026), vec3(0.14, 0.28, 0.3), up);
  base += vec3(1.0, 0.82, 0.5) * pow(max(dot(r, normalize(vec3(0.6, 0.62, 0.5))), 0.0), 14.0) * 1.0;
  base += vec3(0.42, 0.82, 1.0) * pow(max(dot(r, normalize(vec3(-0.62, 0.28, -0.72))), 0.0), 9.0) * 0.5;
  return base;
}

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 R = reflect(-V, N);

  vec3 env = envColor(R);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);

  vec3 col = vColor * (env * 0.55 + 0.1) + vColor * fres * 0.35;
  col += vColor * pow(max(dot(R, normalize(vec3(0.55, 0.78, 0.3))), 0.0), 60.0) * 1.9;

  gl_FragColor = vec4(col, 1.0);
}
`

export function Ribbons({ count = 8000 }: { count?: number }) {
  const geometry = useMemo(() => buildGeometry(count), [count])
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uMorph: { value: 0 },
          uPower: { value: 0 },
          uSurge: { value: 0 },
        },
        vertexShader,
        fragmentShader,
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
    const u = material.uniforms
    u.uTime.value = clock.elapsedTime
    u.uMorph.value = motion.morph
    u.uPower.value = motion.power
    u.uSurge.value = motion.surge
  })

  return <instancedMesh args={[geometry, material, count]} frustumCulled={false} />
}
