/**
 * 把 MediaPipe 的 wasm 运行时复制到 public/ 下，
 * 让手势识别完全本地加载（不需要 CDN，断网也能用）。
 */
import { access, cp, mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const from = resolve(root, 'node_modules/@mediapipe/tasks-vision/wasm')
const to = resolve(root, 'public/mediapipe/wasm')

try {
  await access(from)
} catch {
  console.warn('[assets] @mediapipe/tasks-vision not installed – skipping wasm copy')
  process.exit(0)
}

await mkdir(to, { recursive: true })
await cp(from, to, { recursive: true })
console.log('[assets] mediapipe wasm → public/mediapipe/wasm')
