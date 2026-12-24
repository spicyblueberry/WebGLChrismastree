/**
 * 端到端验证：正式版（localhost）里上传照片是否生效。
 * 用法: node scripts/verify-upload.mjs <port> <outPng>
 */
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const port = process.argv[2] ?? '5280'
const out = process.argv[3] ?? 'shots/upload.png'
const url = process.argv[4] ?? `http://127.0.0.1:${port}/?still=galaxy`
const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const profile = join(process.cwd(), '.edge-verify')
mkdirSync(profile, { recursive: true })

const testPng = join(profile, 'test.png')
// 64x64 渐变 PNG（用 canvas 生成太重，这里直接塞一个有效的 1x1 白色 PNG 再放大无意义；改用 BMP 不行）
// 用最简单的 8x8 纯色 PNG（base64）
writeFileSync(
  testPng,
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAHUlEQVQoU2NkYGD4z0AEYBxVSF+FAAMDAwMAHhkC/e3sF5sAAAAASUVORK5CYII=',
    'base64',
  ),
)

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
    '--remote-debugging-port=9333',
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
      list = await (await fetch('http://127.0.0.1:9333/json/list')).json()
      if (list.length) break
    } catch {}
    await sleep(500)
  }
  const target = list.find((t) => t.type === 'page')
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((r) => (ws.onopen = r))

  let id = 0
  const pending = new Map()
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data)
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
  await send('DOM.enable')
  await send('Page.navigate', { url })
  await sleep(7000)

  const before = await send('Runtime.evaluate', {
    expression: `document.body.innerText.match(/(\\d+) memories|(\\d+) MEMORIES/i)?.[0] ?? 'n/a'`,
    returnByValue: true,
  })
  console.log('before:', before.result.value)

  const doc = await send('DOM.getDocument', { depth: -1 })
  const q = await send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#photo-input' })
  console.log('input nodeId:', q.nodeId)
  if (q.nodeId) {
    await send('DOM.setFileInputFiles', { nodeId: q.nodeId, files: [testPng] })
  }
  await sleep(3500)

  const after = await send('Runtime.evaluate', {
    expression: `document.body.innerText.match(/(\\d+) memories|(\\d+) MEMORIES/i)?.[0] ?? 'n/a'`,
    returnByValue: true,
  })
  console.log('after:', after.result.value)

  const shot = await send('Page.captureScreenshot', { format: 'png' })
  if (shot?.data) {
    writeFileSync(out, Buffer.from(shot.data, 'base64'))
    console.log('screenshot →', out)
  } else {
    console.log('screenshot failed')
  }

  /* 持久化验证：刷新页面后照片应该还在 */
  await send('Page.reload')
  await sleep(6500)
  const reloaded = await send('Runtime.evaluate', {
    expression: `document.body.innerText.match(/(\\d+) memories|(\\d+) MEMORIES/i)?.[0] ?? 'n/a'`,
    returnByValue: true,
  })
  console.log('after reload:', reloaded.result.value)

  ws.close()
}

main()
  .catch((e) => console.error('ERR', e.message))
  .finally(() => {
    child.kill()
    setTimeout(() => process.exit(0), 500)
  })
