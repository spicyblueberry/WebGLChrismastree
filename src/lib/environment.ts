import * as THREE from 'three'

/** 统一色板：全部转换成线性空间，配合 HDR + Bloom 才有“发光”的物理正确感 */
const linear = (hex: string) => {
  const c = new THREE.Color(hex)
  return [c.r, c.g, c.b] as [number, number, number]
}

export const COLORS = {
  tiffany: linear('#81d8d0'),
  tiffanyBright: linear('#c6fbf5'),
  teal: linear('#1e5959'),
  tealDeep: linear('#0a2a2c'),
  champagne: linear('#f2dcb0'),
  gold: linear('#d9b878'),
  warmWhite: linear('#fff4e2'),
  diamond: linear('#cfefff'),
  rose: linear('#f6c9d8'),
}

/**
 * 用程序化几何体烘焙一张 HDR 环境贴图（金属反射的来源）。
 * 好处：完全离线，不必从 CDN 拉 polyhaven 的 hdr。
 */
export function createStudioEnvironment(renderer: THREE.WebGLRenderer) {
  const envScene = new THREE.Scene()

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(40, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vPos;
        void main() {
          vec3 d = normalize(vPos);
          float up = smoothstep(-0.35, 1.0, d.y);
          vec3 low = vec3(0.003, 0.010, 0.012);
          vec3 high = vec3(0.05, 0.15, 0.16);
          vec3 col = mix(low, high, up);
          float horizon = pow(max(0.0, 1.0 - abs(d.y + 0.08) * 2.6), 3.0);
          col += vec3(0.42, 0.28, 0.13) * horizon * 0.5;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  )
  envScene.add(dome)

  /** 柔光板：颜色 > 1 才会在金属上形成清澈的高光 */
  const panel = (hex: string, intensity: number, position: [number, number, number], size: number) => {
    const color = new THREE.Color(hex).multiplyScalar(intensity)
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
    )
    mesh.position.set(...position)
    mesh.lookAt(0, 0, 0)
    envScene.add(mesh)
    return mesh
  }

  panel('#ffe6c2', 7, [10, 14, 8], 12)
  panel('#9ff5ec', 5, [-14, 6, -6], 14)
  panel('#bcd8ff', 3.4, [4, 3, -16], 10)
  panel('#f2dcb0', 2.2, [-8, -10, 10], 8)

  const pmrem = new THREE.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()
  const target = pmrem.fromScene(envScene, 0.04)

  pmrem.dispose()
  envScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (mesh.isMesh) {
      mesh.geometry.dispose()
      ;(mesh.material as THREE.Material).dispose()
    }
  })

  return target
}
