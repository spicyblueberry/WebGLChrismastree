/**
 * 构建单文件离线 demo：把 CSS + JS 全部内联进一个 demo.html。
 * 双击就能打开（file:// 也能跑），不依赖任何本地服务器。
 *
 * 用法: node scripts/build-demo.mjs
 */
import { spawnSync } from 'node:child_process'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const work = resolve(root, '.demo')
await rm(work, { recursive: true, force: true })
await mkdir(work, { recursive: true })

/* ---------------- 1. Tailwind CSS ---------------- */
console.log('[demo] compiling tailwind css …')
const tailwindBin = resolve(root, 'node_modules/@tailwindcss/cli/dist/index.mjs')
const tw = spawnSync(
  process.execPath,
  [tailwindBin, '-i', resolve(root, 'src/index.css'), '-o', resolve(work, 'app.css'), '--minify'],
  { cwd: root, stdio: 'inherit' },
)
if (tw.status !== 0) {
  console.error('[demo] tailwind failed')
  process.exit(tw.status ?? 1)
}

/* ---------------- 2. 打包成 IIFE ---------------- */
console.log('[demo] bundling app …')
await esbuild.build({
  absWorkingDir: root,
  entryPoints: [resolve(root, 'src/main.tsx')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  jsx: 'automatic',
  minify: true,
  outfile: resolve(work, 'app.js'),
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: {
    // CSS 由 Tailwind CLI 单独生成后内联，这里直接忽略 import './index.css'
    '.css': 'empty',
    '.glsl': 'text',
    '.vert': 'text',
    '.frag': 'text',
    '.wgsl': 'text',
    '.png': 'dataurl',
    '.jpg': 'dataurl',
    '.webp': 'dataurl',
    '.svg': 'dataurl',
  },
  logLevel: 'warning',
})

/* ---------------- 3. 内联成单文件 ---------------- */
const css = await readFile(resolve(work, 'app.css'), 'utf8')
const js = await readFile(resolve(work, 'app.js'), 'utf8')

const safeJs = js.replace(/<\/script/gi, '<\\/script')

const html = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="color-scheme" content="dark" />
    <meta name="theme-color" content="#010102" />
    <title>Kitten's Magical Tree · Demo</title>

    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Luxurious+Script&family=Inter:wght@200;300;400;500;600&display=swap"
      rel="stylesheet"
    />

    <style>${css}</style>
    <style>
      html, body { margin: 0; height: 100%; background: #010102; }
      #demo-badge {
        position: fixed;
        left: 50%;
        top: 16px;
        transform: translateX(-50%);
        z-index: 60;
        pointer-events: none;
        font: 500 9px/1 Inter, system-ui, sans-serif;
        letter-spacing: 0.34em;
        text-transform: uppercase;
        color: rgba(129, 216, 208, 0.6);
        background: rgba(4, 14, 16, 0.55);
        border: 1px solid rgba(129, 216, 208, 0.18);
        padding: 8px 16px;
        border-radius: 999px;
        backdrop-filter: blur(10px);
        white-space: nowrap;
      }
      @media (max-width: 720px) { #demo-badge { display: none; } }
    </style>
  </head>
  <body>
    <div id="root"></div>
    <div id="demo-badge">offline demo · 鼠标拖拽旋转 / 左侧按钮操作</div>
    <script>window.__KITTEN_DEMO__ = true;</script>
    <script>${safeJs}</script>
  </body>
</html>
`

const out = resolve(root, 'demo.html')
await writeFile(out, html, 'utf8')
const kb = Math.round(Buffer.byteLength(html) / 1024)
console.log(`[demo] wrote ${out} (${kb} KB)`)
