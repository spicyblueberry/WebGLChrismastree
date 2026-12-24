/**
 * 端到端验证：聚焦一张照片后按 Delete 是否真的删除，且刷新后不再回来。
 * 用法: node scripts/verify-delete.mjs <port> <outPng>
 */
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const port = process.argv[2] ?? '5280'
const out = process.argv[3] ?? 'shots/delete.png'
const base = `http://127.0.0.1:${port}/`
const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const profile = join(process.cwd(), '.edge-verify')
mkdirSync(profile, { recursive: true })

const testPng = join(profile, 'test.png')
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

  const count = async () => {
    const r = await send('Runtime.evaluate', {
      expression: `document.body.innerText.match(/(\\d+) (?:memories|MEMORIES)/i)?.[1] ?? 'n/a'`,
      returnByValue: true,
    })
    return r.result.value
  }

  await send('Page.enable')
  await send('Runtime.enable')
  await send('DOM.enable')

  /* 1. 先上传一张，确保库里有一张“可删的上传照片” */
  await send('Page.navigate', { url: `${base}?still=galaxy` })
  await sleep(7000)
  console.log('start:', await count())
  const doc = await send('DOM.getDocument', { depth: -1 })
  const q = await send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#photo-input' })
  if (q.nodeId) await send('DOM.setFileInputFiles', { nodeId: q.nodeId, files: [testPng] })
  await sleep(3500)
  const uploaded = await count()
  console.log('after upload:', uploaded)

  /* 2. 聚焦最后一张（就是刚上传的），按 Delete */
  await send('Page.navigate', { url: `${base}?still=galaxy&focus=${Number(uploaded) - 1}` })
  await sleep(6000)
  const focused = await send('Runtime.evaluate', {
    expression: `document.body.innerText.includes('A MEMORY') || document.body.innerText.includes('a memory')`,
    returnByValue: true,
  })
  console.log('focused panel visible:', focused.result.value)

  await send('Runtime.evaluate', {
    expression: `window.dispatchEvent(new KeyboardEvent('keydown',{key:'Delete',bubbles:true}))`,
  })
  await sleep(1500)
  console.log('after delete:', await count())

  const shot = await send('Page.captureScreenshot', { format: 'png' })
  if (shot?.data) writeFileSync(out, Buffer.from(shot.data, 'base64'))
  console.log('screenshot →', out)

  /* 3. 刷新，确认删除是持久的 */
  await send('Page.navigate', { url: `${base}?still=galaxy` })
  await sleep(6000)
  console.log('after reload:', await count())

  ws.close()
}

main()
  .catch((e) => console.error('ERR', e.message))
  .finally(() => {
    child.kill()
    setTimeout(() => process.exit(0), 500)
  })
