import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { COLORS } from '../lib/environment'
import { clamp01, gaussian, motion, mulberry32, signals } from '../motion'

const H = 9.2
const R = 3.2
const CENTER_Y = H * 0.5

type RGB = [number, number, number]

const mixRGB = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]

/** 树的颜色：底部深青 → 顶部 Tiffany，再撒一点香槟金与碎钻白 */
function treeColor(t: number, r: number): RGB {
  const base = mixRGB(COLORS.tealDeep, COLORS.tiffany, Math.pow(t, 0.55))
  if (r > 0.978) return COLORS.champagne
  if (r > 0.94) return COLORS.warmWhite
  if (r > 0.86) return COLORS.tiffanyBright
  if (r < 0.24) return mixRGB(base, COLORS.tealDeep, 0.5)
  return base
}

/** 星系的颜色：核心偏暖金，悬臂由 Tiffany 渐变到深青 */
function galaxyColor(radius: number, r: number, bulge: boolean): RGB {
  if (bulge) return r > 0.7 ? COLORS.warmWhite : COLORS.gold
  const base = mixRGB(COLORS.tiffanyBright, COLORS.teal, Math.pow(clamp01(radius / 15), 0.55))
  if (r > 0.96) return COLORS.champagne
  return base
}

function buildGeometry(count: number) {
  const geo = new THREE.OctahedronGeometry(1, 0)

  const aTree = new Float32Array(count * 3)
  const aGalaxy = new Float32Array(count * 3)
  const aColorA = new Float32Array(count * 3)
  const aColorB = new Float32Array(count * 3)
  const aScale = new Float32Array(count)
  const aSeed = new Float32Array(count)

  const rand = mulberry32(0x5eed2024)

  for (let i = 0; i < count; i++) {
    const i3 = i * 3
    const rnd = rand()
    const seed = rand()

    /* ---------------- 圆锥圣诞树 ---------------- */
    const crown = rnd > 0.988
    let tx: number
    let ty: number
    let tz: number

    if (crown) {
      const a = rand() * Math.PI * 2
      const rr = Math.pow(rand(), 2) * 0.16
      tx = Math.cos(a) * rr
      tz = Math.sin(a) * rr
      ty = H + rand() * 0.42
    } else {
      const t = Math.pow(rand(), 0.74)
      const taper = Math.pow(1 - t, 1.12)
      const tier = 0.82 + 0.18 * Math.sin(t * Math.PI * 7.5 + 0.4)
      const shell = 0.5 + 0.5 * Math.sqrt(rand())
      const radius = R * taper * tier * shell
      const angle = rand() * Math.PI * 2 + t * 5.2
      tx = Math.cos(angle) * radius
      tz = Math.sin(angle) * radius
      ty = t * H + (rand() - 0.5) * 0.18
    }

    aTree[i3] = tx
    aTree[i3 + 1] = ty
    aTree[i3 + 2] = tz

    /* ---------------- 螺旋星系 ---------------- */
    const bulge = rand() < 0.1
    let gx: number
    let gy: number
    let gz: number
    let gRadius: number

    if (bulge) {
      const br = Math.pow(rand(), 2.3) * 3.2
      const ba = rand() * Math.PI * 2
      gRadius = br
      gx = Math.cos(ba) * br
      gz = Math.sin(ba) * br
      gy = CENTER_Y + gaussian(rand) * 0.5
    } else {
      const rr = 2.6 + Math.pow(rand(), 0.62) * 13.0
      const arm = i % 4
      const interArm = rand() < 0.18
      const theta = interArm
        ? rand() * Math.PI * 2
        : rr * 0.34 + arm * ((Math.PI * 2) / 4) + gaussian(rand) * 0.42
      gRadius = rr
      gx = Math.cos(theta) * rr
      gz = Math.sin(theta) * rr
      gy = CENTER_Y + gaussian(rand) * (0.34 * Math.exp(-rr / 5) + 0.07)
    }

    aGalaxy[i3] = gx
    aGalaxy[i3 + 1] = gy
    aGalaxy[i3 + 2] = gz

    /* ---------------- 颜色 ---------------- */
    const cA = treeColor(clamp01(ty / H), rand())
    const cB = galaxyColor(gRadius, rand(), bulge)
    aColorA[i3] = cA[0]
    aColorA[i3 + 1] = cA[1]
    aColorA[i3 + 2] = cA[2]
    aColorB[i3] = cB[0]
    aColorB[i3 + 1] = cB[1]
    aColorB[i3 + 2] = cB[2]

    aScale[i] = crown ? 0.1 + rand() * 0.05 : 0.026 + Math.pow(rand(), 2.6) * 0.062
    aSeed[i] = seed
  }

  geo.setAttribute('aTree', new THREE.InstancedBufferAttribute(aTree, 3))
  geo.setAttribute('aGalaxy', new THREE.InstancedBufferAttribute(aGalaxy, 3))
  geo.setAttribute('aColorA', new THREE.InstancedBufferAttribute(aColorA, 3))
  geo.setAttribute('aColorB', new THREE.InstancedBufferAttribute(aColorB, 3))
  geo.setAttribute('aScale', new THREE.InstancedBufferAttribute(aScale, 1))
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(aSeed, 1))
  return geo
}

const vertexShader = /* glsl */ `
uniform float uTime;
uniform float uMorph;
uniform float uPower;
uniform float uSurge;
uniform float uPulse;
uniform vec2  uHand;

attribute vec3  aTree;
attribute vec3  aGalaxy;
attribute vec3  aColorA;
attribute vec3  aColorB;
attribute float aScale;
attribute float aSeed;

varying vec3 vColor;

mat3 axisAngle(vec3 axis, float angle) {
  float s = sin(angle), c = cos(angle), t = 1.0 - c;
  return mat3(
    t*axis.x*axis.x + c,        t*axis.x*axis.y + s*axis.z, t*axis.x*axis.z - s*axis.y,
    t*axis.x*axis.y - s*axis.z, t*axis.y*axis.y + c,        t*axis.y*axis.z + s*axis.x,
    t*axis.x*axis.z + s*axis.y, t*axis.y*axis.z - s*axis.x, t*axis.z*axis.z + c
  );
}

void main() {
  float m = clamp(uMorph, 0.0, 1.0);
  float e = m * m * (3.0 - 2.0 * m);          // smoothstep，形态插值
  float burst = sin(e * 3.14159265);          // 中途向外炸开

  /* --- 树：呼吸 --- */
  vec3 tree = aTree;
  tree.y += sin(uTime * 1.45 + aSeed * 21.0) * 0.05;
  tree.xz *= 1.0 + 0.014 * sin(uTime * 0.78 + aSeed * 7.0);

  /* --- 星系：自转 + 轻微上下浮动 --- */
  float ang = uTime * 0.05 + e * 0.95;
  float ca = cos(ang), sa = sin(ang);
  vec3 gal = aGalaxy;
  gal.xz = vec2(ca * gal.x - sa * gal.z, sa * gal.x + ca * gal.z);
  gal.y += sin(uTime * 0.85 + aSeed * 11.0) * 0.07;

  vec3 dir = normalize(gal - tree + vec3(0.0001));
  vec3 pos = mix(tree, gal, e) + dir * burst * (1.0 + aSeed * 4.6);
  pos.y += burst * (1.0 - aSeed) * 0.9;

  /* --- 每颗粒子的晶体自转 --- */
  float spark = step(0.88, aSeed);
  float sc = aScale * (1.0 - e * 0.5) * (1.0 + spark * 0.55);
  vec3 axis = normalize(vec3(sin(aSeed * 31.0), 0.72, cos(aSeed * 17.0)));
  mat3 rot = axisAngle(axis, uTime * (0.5 + aSeed * 1.1) + aSeed * 40.0);
  vec3 local = rot * position * sc;

  /* --- 手部导致的轻微视差，让整棵树“看着”你 --- */
  pos.x += (uHand.x - 0.5) * 0.55;
  pos.y += (uHand.y - 0.5) * 0.4;

  vec4 mv = modelViewMatrix * vec4(pos + local, 1.0);
  gl_Position = projectionMatrix * mv;

  vec3 n = normalize(normalMatrix * (rot * normal));
  vec3 viewDir = normalize(-mv.xyz);
  float rim = pow(1.0 - abs(dot(n, viewDir)), 3.0);

  vec3 base = mix(aColorA, aColorB, e);
  float twinkle = 0.5 + 0.5 * sin(uTime * (1.4 + aSeed * 1.6) + aSeed * 61.0);
  float level = 0.06 + uPower * (0.42 + twinkle * 0.22 + rim * 0.95 + spark * 1.3);
  level *= 0.62 + 0.5 * fract(aSeed * 13.7);

  /* 沿树干向上爬升的能量脉冲 */
  float band = fract(uTime * 0.1) * 1.35 - aTree.y * 0.13;
  float wave = exp(-band * band * 26.0);
  level += wave * uPulse * uPower * 1.1;

  /* 开机时从底部扫到顶端的白色冲击波 */
  float surgeBand = (aTree.y / 9.2) * 1.3 - (1.0 - uSurge) * 1.7;
  level += uSurge * exp(-surgeBand * surgeBand * 9.0) * 1.8;

  /* 星系核心密度太高，稍微收一点，保留悬臂的层次 */
  float coreTrim = 1.0 - 0.45 * (1.0 - smoothstep(1.5, 8.5, length(aGalaxy.xz)));
  level *= mix(1.0, coreTrim, e);

  vColor = base * level + vec3(uSurge * 0.1);
}
`

const fragmentShader = /* glsl */ `
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(vColor, 1.0);
}
`

export function MagicTree({ count = 50000 }: { count?: number }) {
  const meshRef = useRef<THREE.InstancedMesh>(null!)

  const geometry = useMemo(() => buildGeometry(count), [count])
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uMorph: { value: 0 },
          uPower: { value: 0 },
          uSurge: { value: 0 },
          uPulse: { value: 1 },
          uHand: { value: new THREE.Vector2(0.5, 0.5) },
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
    const t = clock.elapsedTime
    const u = material.uniforms
    u.uTime.value = t
    u.uMorph.value = motion.morph
    u.uPower.value = motion.power
    u.uSurge.value = motion.surge
    u.uPulse.value = 0.7 + 0.3 * Math.sin(t * 0.6)
    u.uHand.value.set(signals.active ? signals.x : 0.5, signals.active ? signals.y : 0.5)
    if (meshRef.current) meshRef.current.rotation.y = 0
  })

  return <instancedMesh ref={meshRef} args={[geometry, material, count]} frustumCulled={false} />
}
