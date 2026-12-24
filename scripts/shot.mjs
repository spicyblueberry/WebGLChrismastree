/**
 * 一条命令完成：启动无头 Edge → 打开若干状态 → 收集控制台错误 → 截图 → 关掉浏览器。
 * 好处：不会再留下吃 CPU 的后台浏览器进程。
 *
 * 用法（先跑 node scripts/serve.mjs dist 5279）：
 *   node scripts/shot.mjs
 * 环境变量：EDGE_PATH / CDP_PORT / BASE_URL
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const EDGE =
  process.env.EDGE_PATH ||
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const PORT = Number(process.env.CDP_PORT || 9333)
const BASE = process.env.BASE_URL || 'http://127.0.0.1:5279'

const SHOTS = [
  ['/?still=tree', 'shots/tree.png', 6000],
  ['/?still=galaxy', 'shots/galaxy.png', 6000],
  ['/?demo=1', 'shots/demo.png', 8000],
]

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

if (!existsSync(EDGE)) {
  console.error(`browser not found: ${EDGE}`)
  process.exit(1)
}

await mkdir('shots', { recursive: true })

const child = spawn(
  EDGE,
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu-sandbox',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--hide-scrollbars',
    '--window-size=1440,900',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${resolve('.edge-shot')}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
)

let code = 0
try {
  // 等 CDP 端口就绪
  let version
  for (let i = 0; i < 75; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`)
      if (r.ok) {
        version = await r.json()
        break
      }
    } catch {
      /* not yet */
    }
    await sleep(400)
  }
  if (!version) throw new Error('CDP did not start')

  const tabs = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
  const page = tabs.find((t) => t.type === 'page')
  if (!page) throw new Error('no page target')

  const ws = new WebSocket(page.webSocketDebuggerUrl)
  let seq = 0
  const pending = new Map()
  const logs = []

  const send = (method, params = {}) =>
    new Promise((resolveSend) => {
      const id = ++seq
      pending.set(id, resolveSend)
      ws.send(JSON.stringify({ id, method, params }))
    })

  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data)
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg.result)
      pending.delete(msg.id)
      return
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails
      logs.push(`[exception] ${d.exception?.description ?? d.text}`)
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      logs.push(`[console.error] ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`)
    }
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      logs.push(`[log.error] ${msg.params.entry.text}`)
    }
  }

  await new Promise((res, rej) => {
    ws.onopen = res
    ws.onerror = rej
  })

  await send('Runtime.enable')
  await send('Log.enable')
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  })

  for (const [path, out, wait] of SHOTS) {
    await send('Page.navigate', { url: BASE + path })
    await sleep(wait)
    const shot = await send('Page.captureScreenshot', { format: 'png' })
    await writeFile(out, Buffer.from(shot.data, 'base64'))
    console.log(`saved ${out}`)
  }

  console.log(logs.length ? logs.join('\n') : '(no errors)')
  ws.close()
} catch (err) {
  console.error('shot failed:', err.message)
  code = 1
} finally {
  // 先优雅关闭，再兜底 kill
  try {
    const v = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()
    const bws = new WebSocket(v.webSocketDebuggerUrl)
    await new Promise((res) => {
      bws.onopen = () => {
        bws.send(JSON.stringify({ id: 1, method: 'Browser.close' }))
        setTimeout(res, 600)
      }
      bws.onerror = res
    })
    bws.close()
  } catch {
    /* ignore */
  }
  child.kill()
  setTimeout(() => process.exit(code), 800)
}
