import * as THREE from 'three'
import { mulberry32, type PhotosItem } from '../motion'

/* ------------------------------------------------------------------ *
 *  程序化“梦境照片” —— 不依赖任何外链图片，离线也能拥有完整画廊
 * ------------------------------------------------------------------ */

interface Palette {
  sky: [string, string, string]
  orb: string
  orbSoft: string
  ridge: [string, string, string]
  water: string
  accent: string
}

const PALETTES: Palette[] = [
  {
    sky: ['#02060b', '#0a2a33', '#134e4f'],
    orb: 'rgba(242, 220, 176, 0.95)',
    orbSoft: 'rgba(129, 216, 208, 0.45)',
    ridge: ['rgba(7, 34, 39, 0.82)', 'rgba(4, 20, 24, 0.92)', 'rgba(2, 9, 11, 0.98)'],
    water: 'rgba(129, 216, 208, 0.5)',
    accent: '#81d8d0',
  },
  {
    sky: ['#030205', '#150d1c', '#2b1830'],
    orb: 'rgba(255, 226, 194, 0.92)',
    orbSoft: 'rgba(216, 180, 255, 0.32)',
    ridge: ['rgba(30, 12, 34, 0.85)', 'rgba(16, 7, 20, 0.93)', 'rgba(5, 2, 8, 0.98)'],
    water: 'rgba(236, 192, 255, 0.42)',
    accent: '#d9b878',
  },
  {
    sky: ['#010507', '#04222a', '#06403f'],
    orb: 'rgba(210, 255, 250, 0.9)',
    orbSoft: 'rgba(129, 216, 208, 0.55)',
    ridge: ['rgba(3, 40, 44, 0.8)', 'rgba(2, 24, 27, 0.92)', 'rgba(1, 11, 13, 0.98)'],
    water: 'rgba(200, 250, 246, 0.55)',
    accent: '#a9e8e2',
  },
  {
    sky: ['#04030a', '#101a33', '#1e3f4e'],
    orb: 'rgba(247, 232, 205, 0.9)',
    orbSoft: 'rgba(120, 190, 255, 0.38)',
    ridge: ['rgba(9, 20, 42, 0.86)', 'rgba(5, 12, 26, 0.93)', 'rgba(2, 5, 12, 0.98)'],
    water: 'rgba(150, 210, 255, 0.45)',
    accent: '#bcd8ff',
  },
  {
    sky: ['#050204', '#28120f', '#4a2a1c'],
    orb: 'rgba(255, 214, 168, 0.95)',
    orbSoft: 'rgba(255, 168, 120, 0.32)',
    ridge: ['rgba(38, 18, 14, 0.85)', 'rgba(22, 10, 8, 0.93)', 'rgba(8, 4, 3, 0.98)'],
    water: 'rgba(255, 200, 150, 0.4)',
    accent: '#f2dcb0',
  },
]

export function paintDreamscape(seed: number, width = 720, height = 900): HTMLCanvasElement {
  const rand = mulberry32(seed)
  const pal = PALETTES[Math.floor(rand() * PALETTES.length)]
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!

  /* ---- sky ---- */
  const sky = ctx.createLinearGradient(0, 0, 0, height)
  sky.addColorStop(0, pal.sky[0])
  sky.addColorStop(0.55, pal.sky[1])
  sky.addColorStop(1, pal.sky[2])
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, width, height)

  /* ---- stars ---- */
  for (let i = 0; i < 190; i++) {
    const x = rand() * width
    const y = Math.pow(rand(), 1.5) * height * 0.72
    const r = rand() * 1.5 + 0.2
    ctx.globalAlpha = 0.15 + rand() * 0.75
    ctx.fillStyle = rand() > 0.82 ? pal.accent : '#ffffff'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1

  /* ---- aurora ribbons ---- */
  const ribbons = Math.floor(rand() * 3)
  for (let i = 0; i < ribbons; i++) {
    const y0 = height * (0.18 + rand() * 0.22)
    const grad = ctx.createLinearGradient(0, y0, width, y0 + 180)
    grad.addColorStop(0, 'rgba(0,0,0,0)')
    grad.addColorStop(0.5, pal.orbSoft)
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.strokeStyle = grad
    ctx.lineWidth = 24 + rand() * 62
    ctx.lineCap = 'round'
    ctx.globalAlpha = 0.28
    ctx.beginPath()
    ctx.moveTo(-60, y0 + rand() * 60)
    ctx.bezierCurveTo(width * 0.3, y0 - 90, width * 0.65, y0 + 140, width + 60, y0 - 40)
    ctx.stroke()
  }
  ctx.globalAlpha = 1

  /* ---- glowing orb ---- */
  const ox = width * (0.24 + rand() * 0.52)
  const oy = height * (0.26 + rand() * 0.16)
  const orbR = 52 + rand() * 74
  const halo = ctx.createRadialGradient(ox, oy, 0, ox, oy, orbR * 5.2)
  halo.addColorStop(0, pal.orb)
  halo.addColorStop(0.16, pal.orb)
  halo.addColorStop(0.32, pal.orbSoft)
  halo.addColorStop(0.68, 'rgba(2, 10, 12, 0)')
  ctx.fillStyle = halo
  ctx.fillRect(0, 0, width, height)

  /* ---- floating bokeh ---- */
  for (let i = 0; i < 26; i++) {
    const x = rand() * width
    const y = height * (0.15 + rand() * 0.55)
    const r = 2 + rand() * 9
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3)
    g.addColorStop(0, `rgba(255,255,255,${0.1 + rand() * 0.22})`)
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r * 3, 0, Math.PI * 2)
    ctx.fill()
  }

  /* ---- mountain ridges ---- */
  const horizon = height * 0.68
  for (let layer = 0; layer < 3; layer++) {
    const baseY = horizon + layer * height * 0.075
    const amp = 78 - layer * 20
    const freq = 0.004 + layer * 0.0022
    ctx.beginPath()
    ctx.moveTo(-20, height + 20)
    for (let x = -20; x <= width + 20; x += 8) {
      const y =
        baseY -
        Math.abs(Math.sin(x * freq + layer * 2.1 + seed * 0.03)) * amp -
        Math.sin(x * freq * 3.4 + layer) * amp * 0.22
      ctx.lineTo(x, y)
    }
    ctx.lineTo(width + 20, height + 20)
    ctx.closePath()
    ctx.fillStyle = pal.ridge[layer]
    ctx.fill()
  }

  /* ---- water reflection ---- */
  const waterTop = height * 0.9
  const waterGrad = ctx.createLinearGradient(0, waterTop, 0, height)
  waterGrad.addColorStop(0, 'rgba(2, 10, 12, 0)')
  waterGrad.addColorStop(0.4, pal.water)
  waterGrad.addColorStop(1, 'rgba(1, 4, 5, 0.9)')
  ctx.globalAlpha = 0.28
  ctx.fillStyle = waterGrad
  ctx.fillRect(0, waterTop, width, height - waterTop)
  ctx.globalAlpha = 1

  ctx.strokeStyle = pal.orb
  ctx.lineWidth = 1.4
  ctx.globalAlpha = 0.35
  for (let i = 0; i < 22; i++) {
    const y = waterTop + 6 + i * 5.1
    const w = 30 + rand() * 150
    const x = ox - w / 2 + (rand() - 0.5) * 40
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + w, y)
    ctx.stroke()
  }
  ctx.globalAlpha = 1

  /* ---- grain ---- */
  const img = ctx.getImageData(0, 0, width, height)
  const px = img.data
  for (let i = 0; i < px.length; i += 4) {
    const n = (rand() - 0.5) * 12
    px[i] = Math.max(0, Math.min(255, px[i] + n))
    px[i + 1] = Math.max(0, Math.min(255, px[i + 1] + n))
    px[i + 2] = Math.max(0, Math.min(255, px[i + 2] + n))
  }
  ctx.putImageData(img, 0, 0)

  /* ---- vignette ---- */
  const vig = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.32,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.78,
  )
  vig.addColorStop(0, 'rgba(0,0,0,0)')
  vig.addColorStop(1, 'rgba(0,0,0,0.62)')
  ctx.fillStyle = vig
  ctx.fillRect(0, 0, width, height)

  return canvas
}

export function makePhotoTexture(seed: number): THREE.Texture {
  const canvas = paintDreamscape(seed)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return tex
}

/** 6 重对称的程序化雪花精灵 */
export function makeSnowTexture(size = 128): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d')!
  ctx.translate(size / 2, size / 2)
  ctx.strokeStyle = 'rgba(235, 253, 255, 0.95)'
  ctx.lineCap = 'round'
  ctx.shadowColor = 'rgba(180, 240, 255, 0.9)'
  ctx.shadowBlur = 10
  ctx.lineWidth = 2.2
  for (let i = 0; i < 6; i++) {
    ctx.save()
    ctx.rotate((i / 6) * Math.PI * 2)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(0, -size * 0.36)
    ctx.moveTo(0, -size * 0.14)
    ctx.lineTo(-size * 0.07, -size * 0.22)
    ctx.moveTo(0, -size * 0.14)
    ctx.lineTo(size * 0.07, -size * 0.22)
    ctx.moveTo(0, -size * 0.26)
    ctx.lineTo(-size * 0.05, -size * 0.32)
    ctx.moveTo(0, -size * 0.26)
    ctx.lineTo(size * 0.05, -size * 0.32)
    ctx.stroke()
    ctx.restore()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 柔和圆形光斑，用于雪原粒子 */
export function makeSoftSprite(size = 64): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.35, 'rgba(255,255,255,0.55)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/* ------------------------------------------------------------------ *
 *  默认画廊内容
 * ------------------------------------------------------------------ */

const TITLES: Array<[string, string]> = [
  ['First Snow', 'a quiet wish'],
  ['Tiffany Dawn', 'the light returns'],
  ['Kitten’s Lullaby', 'hush, little star'],
  ['The Glass Lake', 'where the moon drinks'],
  ['Midnight Bloom', 'petals of frost'],
  ['Aurora Ribbon', 'the sky remembers'],
  ['Champagne Moon', 'a toast to winter'],
  ['Somewhere Soft', 'keep this one'],
]

export const DEFAULT_PHOTOS = TITLES.map(([title, subtitle], i) => ({
  id: `dream-${i}`,
  src: null,
  seed: 1207 + i * 97,
  title,
  subtitle,
  aspect: 720 / 900,
})) satisfies PhotosItem[]
