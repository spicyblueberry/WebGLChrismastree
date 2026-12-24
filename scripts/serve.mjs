/**
 * 零依赖静态服务器：用来运行 dist/（正式版）。
 * 用法: node scripts/serve.mjs [dist] [port] [--open]
 *   --open  启动后自动打开默认浏览器（手势需要 localhost 才能用摄像头）
 */
import { createServer } from 'node:http'
import { exec } from 'node:child_process'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize, resolve, sep } from 'node:path'

const root = resolve(process.argv[2] ?? 'dist')
const port = Number(process.argv[3] ?? 5280)
const wantOpen = process.argv.includes('--open')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
  '.woff2': 'font/woff2',
}

async function handler(req, res) {
  const urlPath = decodeURIComponent((req.url ?? '/').split('?')[0])
  let file = normalize(join(root, urlPath === '/' ? 'index.html' : urlPath))
  if (!file.startsWith(root + sep) && file !== root) {
    res.statusCode = 403
    res.end('forbidden')
    return
  }
  try {
    const info = await stat(file)
    if (info.isDirectory()) file = join(file, 'index.html')
    const data = await readFile(file)
    res.setHeader('content-type', MIME[extname(file)] ?? 'application/octet-stream')
    res.setHeader('cache-control', 'no-store')
    res.setHeader('cross-origin-opener-policy', 'same-origin')
    res.end(data)
  } catch {
    // SPA fallback
    try {
      const data = await readFile(join(root, 'index.html'))
      res.setHeader('content-type', MIME['.html'])
      res.end(data)
    } catch {
      res.statusCode = 404
      res.end('not found')
    }
  }
}

function start(p) {
  const server = createServer(handler)
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE' && p < 5299) {
      console.log(`port ${p} busy, trying ${p + 1} …`)
      start(p + 1)
    } else {
      console.error(err.message)
      process.exit(1)
    }
  })
  server.listen(p, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${p}/`
    console.log('')
    console.log("  Kitten's Magical Tree  →  " + url)
    console.log('  手势模式需要这个地址（localhost）才能调用摄像头｜Ctrl+C 停止')
    console.log('')
    if (wantOpen) {
      const cmd =
        process.platform === 'win32'
          ? `start "" "${url}"`
          : process.platform === 'darwin'
            ? `open "${url}"`
            : `xdg-open "${url}"`
      exec(cmd, () => {})
    }
  })
}

start(port)
