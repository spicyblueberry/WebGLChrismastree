/**
 * 通用 CDP 截图/取数：node scripts/cdp-shot.mjs <url> <outPng> <waitMs> [jsExpr]
 * 例：node scripts/cdp-shot.mjs "http://127.0.0.1:5280/?still=galaxy&focus=0" shots/f.png 8000 "__KT_PHOTOS()"
 */
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const url = process.argv[2]
const out = process.argv[3] ?? 'shots/cdp.png'
const waitMs = Number(process.argv[4] ?? 8000)
const expr = process.argv[5]
const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const profile = join(process.cwd(), '.edge-cdp-shot')
mkdirSync(profile, { recursive: true })

const child = spawn(
  edge,
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu-sandbox',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--hide-scrollbars',
    '--window-size=1600,900',
    '--remote-debugging-port=9335',
    `--user-data-dir=${profile}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function main() {
  let list
  for (let i = 0; i < 40; i++) {
    try {
      list = await (await fetch('http://127.0.0.1:9335/json/list')).json()
      if (list.length) break
    } catch {}
    await sleep(400)
  }
  const target = list.find((t) => t.type === 'page')
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((r) => (ws.onopen = r))

  let id = 0
  const pending = new Map()
  const errors = []
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data)
    if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(msg.params.exceptionDetails.exception?.description ?? 'exception')
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '))
    }
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result)
    }
  }
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const mid = ++id
      pending.set(mid, { resolve, reject })
      ws.send(JSON.stringify({ id: mid, method, params }))
    })

  await send('Page.enable')
  await send('Runtime.enable')
  await send('Page.navigate', { url })
  await sleep(waitMs)

  if (expr) {
    const r = await send('Runtime.evaluate', {
      expression: expr,
      returnByValue: true,
      awaitPromise: true,
    })
    console.log('eval:', JSON.stringify(r.result?.value ?? r.result?.description ?? null))
  }

  const metrics = await send('Page.getLayoutMetrics')
  console.log('viewport:', JSON.stringify(metrics.cssLayoutViewport))
  const shot = await send('Page.captureScreenshot', { format: 'png' })
  if (shot?.data) {
    writeFileSync(out, Buffer.from(shot.data, 'base64'))
    console.log('screenshot →', out)
  }
  console.log('errors:', errors.slice(0, 6))
  ws.close()
}

main()
  .catch((e) => console.error('ERR', e.message))
  .finally(() => {
    child.kill()
    setTimeout(() => process.exit(0), 500)
  })
