/**
 * 手势状态机单元测试（不进浏览器，直接喂合成的 21 个关键点）
 * 用法: node scripts/test-gesture.mjs
 */
import { build } from 'esbuild'
import { mkdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'

const root = process.cwd()
const tmp = join(root, '.tmp')
mkdirSync(tmp, { recursive: true })
const entry = join(tmp, 'gesture-entry.ts')
writeFileSync(
  entry,
  "export { GestureManager } from '../src/gestures/GestureManager'\nexport { signals } from '../src/motion'\n",
)
const outfile = join(tmp, 'gesture-bundle.mjs')
await build({
  entryPoints: [entry],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile,
  external: ['@mediapipe/tasks-vision'],
  logLevel: 'error',
})
const { GestureManager, signals } = await import(pathToFileURL(outfile).href + '?t=' + Date.now())

/* ---------------- 合成手部关键点（21 点，画面坐标 y 向下） ---------------- */
const mk = (rows) => rows.map(([x, y]) => ({ x, y, z: 0 }))

const OPEN = mk([
  [0.5, 0.82], // 0  wrist
  [0.41, 0.76], [0.36, 0.7], [0.3, 0.62], [0.24, 0.54], // 1-4 thumb
  [0.43, 0.6], [0.43, 0.52], [0.43, 0.45], [0.43, 0.37], // 5-8 index
  [0.49, 0.57], [0.49, 0.49], [0.49, 0.42], [0.49, 0.34], // 9-12 middle
  [0.55, 0.59], [0.55, 0.51], [0.55, 0.44], [0.55, 0.36], // 13-16 ring
  [0.6, 0.63], [0.6, 0.55], [0.6, 0.49], [0.6, 0.43], // 17-20 pinky
])

// 捏合：拇指尖碰到食指尖，其余三指伸直
const PINCH = mk([
  [0.5, 0.82],
  [0.41, 0.76], [0.36, 0.7], [0.38, 0.59], [0.42, 0.52],
  [0.43, 0.6], [0.43, 0.55], [0.42, 0.53], [0.42, 0.51],
  [0.49, 0.57], [0.49, 0.49], [0.49, 0.42], [0.49, 0.34],
  [0.55, 0.59], [0.55, 0.51], [0.55, 0.44], [0.55, 0.36],
  [0.6, 0.63], [0.6, 0.55], [0.6, 0.49], [0.6, 0.43],
])

// 半松手：捏完手没完全张开（pinch 约 0.53，旧版永远无法重新上膛）
const HALF = mk([
  [0.5, 0.82],
  [0.41, 0.76], [0.36, 0.7], [0.33, 0.63], [0.3, 0.58],
  [0.43, 0.6], [0.43, 0.52], [0.43, 0.5], [0.43, 0.48],
  [0.49, 0.57], [0.49, 0.49], [0.49, 0.42], [0.49, 0.34],
  [0.55, 0.59], [0.55, 0.51], [0.55, 0.44], [0.55, 0.36],
  [0.6, 0.63], [0.6, 0.55], [0.6, 0.49], [0.6, 0.43],
])

// 握拳：四指蜷进掌心，拇指压在拳面上
const FIST = mk([
  [0.5, 0.82],
  [0.41, 0.76], [0.4, 0.7], [0.42, 0.66], [0.44, 0.62],
  [0.43, 0.6], [0.43, 0.58], [0.44, 0.6], [0.47, 0.62],
  [0.49, 0.57], [0.49, 0.56], [0.5, 0.58], [0.52, 0.6],
  [0.55, 0.59], [0.55, 0.57], [0.55, 0.59], [0.53, 0.61],
  [0.6, 0.63], [0.6, 0.62], [0.59, 0.63], [0.56, 0.63],
])

const rotate = (hand, a) => {
  const wx = hand[0].x
  const wy = hand[0].y
  const c = Math.cos(a)
  const s = Math.sin(a)
  return hand.map((p) => {
    const x = p.x - wx
    const y = p.y - wy
    return { x: wx + x * c - y * s, y: wy + x * s + y * c, z: 0 }
  })
}

function sim() {
  const counts = { pull: 0, open: 0, assemble: 0, pinch: 0 }
  const mgr = new GestureManager(
    {},
    {
      onPull: () => counts.pull++,
      onOpen: () => counts.open++,
      onAssemble: () => counts.assemble++,
      onPinch: () => counts.pinch++,
      onStatus: () => {},
    },
  )
  let t = performance.now() + 2000
  const feed = (hand, frames = 1, stepMs = 33) => {
    for (let i = 0; i < frames; i++) {
      t += stepMs
      mgr.lastSeen = t
      mgr.analyze(hand, t)
    }
  }
  return { counts, feed, mgr }
}

let failed = 0
const check = (name, cond, extra = '') => {
  if (!cond) failed++
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  -> ' + extra : ''}`)
}

/* ---------------- A. 捏合：可以连续抓多张 ---------------- */
{
  const s = sim()
  s.feed(OPEN, 10)
  const p0 = s.counts.pinch
  s.feed(PINCH, 8)
  check('第 1 次捏合触发', s.counts.pinch === p0 + 1, `pinch=${signals.pinch.toFixed(2)}`)
  s.feed(PINCH, 30) // 一直捏着不松
  check('一直捏着只触发一次', s.counts.pinch === p0 + 1)
  s.feed(HALF, 40) // 半松 1.3 秒
  s.feed(PINCH, 8)
  check('半松手后第 2 次捏合仍能触发', s.counts.pinch === p0 + 2)
  s.feed(HALF, 40)
  s.feed(PINCH, 8)
  check('第 3 次捏合仍能触发', s.counts.pinch === p0 + 3)
}

/* ---------------- B. 握拳不算捏合 ---------------- */
{
  const s = sim()
  s.feed(OPEN, 10)
  const before = s.counts.pinch
  s.feed(FIST, 20)
  check('握拳不会误触发捏合', s.counts.pinch === before, `fist=${signals.fist}`)
  check('握拳姿态被识别', signals.fist === true)
}

/* ---------------- C. 握拳旋转 → 合上，掉帧不丢累计 ---------------- */
{
  const s = sim()
  s.feed(OPEN, 12) // 张手 → 炸开
  const opened = s.counts.open
  check('张手触发一次炸开', opened >= 1)
  s.feed(OPEN, 90) // 手一直张着别动
  check('一直张手不会反复炸开', s.counts.open === opened, `open=${s.counts.open}`)

  // 握拳并慢慢转手腕 0.1 rad/帧，中间故意插入 2 帧“手抖掉识别”
  const a0 = s.counts.assemble
  for (let i = 0; i < 12; i++) {
    if (i === 5 || i === 6) {
      s.feed(HALF, 1) // 模拟关键点抖一帧，不算握拳
      continue
    }
    s.feed(rotate(FIST, i * 0.1), 1)
  }
  check('握拳旋转能够触发合上', s.counts.assemble > a0, `assemble=${s.counts.assemble}`)

  // 合上之后手自然放松张开：不应该马上又炸开
  const opened2 = s.counts.open
  s.feed(OPEN, 120) // 保持张开 4 秒
  check('合上后放松张开不会马上再炸开', s.counts.open === opened2, `open=${s.counts.open}`)

  // 再握一次再张开 → 才是真正的“张手炸开”
  s.feed(FIST, 10)
  s.feed(OPEN, 20)
  check('重新握一下再张开可以再次炸开', s.counts.open > opened2, `open=${s.counts.open}`)
}

/* ---------------- D. 每次重新握拳旋转都能合上 ---------------- */
{
  const s = sim()
  for (let round = 1; round <= 3; round++) {
    const before = s.counts.assemble
    s.feed(rotate(FIST, 0), 5)
    for (let i = 1; i <= 12; i++) s.feed(rotate(FIST, i * 0.1), 1)
    // 停 1.6 秒，等冷却结束
    s.feed(FIST, 50)
    check(`第 ${round} 次握拳旋转合上`, s.counts.assemble > before, `assemble=${s.counts.assemble}`)
  }
}

console.log(failed ? `\n${failed} 项失败` : '\n全部通过')
process.exit(failed ? 1 : 0)
