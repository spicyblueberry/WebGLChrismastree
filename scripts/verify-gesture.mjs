/**
 * 验证正式版的手势链路：伪造摄像头 → 点击 BEGIN WITH GESTURE → 观察状态。
 * 用法: node scripts/verify-gesture.mjs <port> <outPng>
 */
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const port = process.argv[2] ?? '5280'
const out = process.argv[3] ?? 'shots/gesture.png'
const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const profile = join(process.cwd(), '.edge-gesture')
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
    '--window-size=1440,900',
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--autoplay-policy=no-user-gesture-required',
    '--remote-debugging-port=9334',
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
      list = await (await fetch('http://127.0.0.1:9334/json/list')).json()
      if (list.length) break
    } catch {}
    await sleep(500)
  }
  const target = list.find((t) => t.type === 'page')
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((r) => (ws.onopen = r))

  let id = 0
  const pending = new Map()
  const logs = []
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data)
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      logs.push(msg.params.args.map((a) => a.value ?? a.description).join(' '))
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      logs.push('EXC ' + (msg.params.exceptionDetails.exception?.description ?? ''))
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
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/` })
  await sleep(5000)

  const clicked = await send('Runtime.evaluate', {
    expression: `(() => {
      const b = [...document.querySelectorAll('button')].find(x => /gesture/i.test(x.innerText))
      if (b) { b.click(); return b.innerText }
      return 'no-button:' + document.body.innerText.slice(0, 120)
    })()`,
    returnByValue: true,
  })
  console.log('clicked:', clicked.result.value)

  await sleep(14000)

  const state = await send('Runtime.evaluate', {
    expression: `(() => {
      const t = document.body.innerText
      const pill = [...document.querySelectorAll('*')].map(e => e.textContent || '')
        .find(s => /HAND TRACKING|CALIBRATING|MOUSE MODE|CAMERA BLOCKED/.test(s.trim()) && s.length < 60)
      return { pill: pill?.trim(), hasVideo: !!document.querySelector('video')?.srcObject }
    })()`,
    returnByValue: true,
  })
  console.log('state:', JSON.stringify(state.result.value))
  console.log('errors:', logs.slice(0, 5))

  const shot = await send('Page.captureScreenshot', { format: 'png' })
  if (shot?.data) {
    writeFileSync(out, Buffer.from(shot.data, 'base64'))
    console.log('screenshot →', out)
  }
  ws.close()
}

main()
  .catch((e) => console.error('ERR', e.message))
  .finally(() => {
    child.kill()
    setTimeout(() => process.exit(0), 500)
  })
