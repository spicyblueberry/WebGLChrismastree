/**
 * 所有高频动画共享的可变状态。
 * 渲染循环只读写这里，绝不经过 React state —— 这是 60fps 的前提。
 */

export type Mode = 'off' | 'tree' | 'galaxy'

export interface PhotosItem {
  id: string
  /** null 表示使用程序化生成的梦境图片 */
  src: string | null
  seed: number
  title: string
  subtitle: string
  /** 宽 / 高，用于让照片等比塞进相框 */
  aspect?: number
}

export const motion = {
  /** 0 = 熄灯, 1 = 全部点亮 */
  power: 0,
  powerTarget: 0,
  /** 0 = 圣诞树, 1 = 螺旋星系 */
  morph: 0,
  morphTarget: 0,
  /** 开机瞬间的白色能量浪涌，随时间衰减 */
  surge: 1,
  /** 世界整体 Y 轴旋转（惯性） */
  rotation: 0,
  rotationVel: 0,
  /** 当前被准心指着的照片序号，-1 表示无 */
  hover: -1,
  /** 被“抓”到眼前的照片序号 */
  focus: -1,
  /** 捏合强度 0..1 */
  pinch: 0,
  /** 拉绳被拉下的比例 0..1 */
  pull: 0,
  /** 相机额外抬高（画廊模式） */
  elevation: 0,
}

export interface HandSignals {
  active: boolean
  /** 已镜像 + 数码变焦 + 平滑后的屏幕坐标 (0..1, y 向下) */
  x: number
  y: number
  /** 每帧的水平位移，用于旋转惯性 */
  dx: number
  pinch: number
  fist: boolean
  open: boolean
  pointing: boolean
  /** 握拳向下拉的进度 0..1 */
  pull: number
  /** 握拳旋转累计角度（弧度） */
  spin: number
}

export const signals: HandSignals = {
  active: false,
  x: 0.5,
  y: 0.5,
  dx: 0,
  pinch: 0,
  fist: false,
  open: false,
  pointing: false,
  pull: 0,
  spin: 0,
}

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

export const clamp01 = (v: number) => clamp(v, 0, 1)

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** 帧率无关的指数插值 */
export const damp = (current: number, target: number, lambda: number, dt: number) =>
  lerp(current, target, 1 - Math.exp(-lambda * Math.min(dt, 0.1)))

export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 近似高斯分布 */
export function gaussian(rand: () => number) {
  return (rand() + rand() + rand() + rand() - 2) * 0.7071
}
