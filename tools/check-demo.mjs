// 离线演示四组样例的冒烟检查：用本机 Chrome 打开 file:// 页面，确认每组都能出结果。
// 用法：node tools/check-demo.mjs
// 依赖本机 Chrome/Edge；CI 不跑此脚本（无浏览器），只作为发布前自检。
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const pageUrl = 'file:///' + path.join(root, 'demo', 'index.html').replace(/\\/g, '/')

const candidates = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
].filter(Boolean)

const chrome = candidates.find((p) => fs.existsSync(p))
if (!chrome) {
  console.error('找不到 Chrome/Edge；设置 CHROME_PATH 后重试。')
  process.exit(2)
}

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'yanhe-demo-check-'))
const port = 9333
const proc = spawn(chrome, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--allow-file-access-from-files',
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'
], { stdio: 'ignore' })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function getPage() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
      const page = list.find((t) => t.type === 'page')
      if (page) return page
    } catch {}
    await sleep(250)
  }
  throw new Error('Chrome 未就绪')
}

const page = await getPage()
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve)
  ws.addEventListener('error', reject)
})

let seq = 0
function rpc(method, params = {}) {
  return new Promise((resolve) => {
    const id = ++seq
    const onMessage = (event) => {
      const msg = JSON.parse(event.data)
      if (msg.id !== id) return
      ws.removeEventListener('message', onMessage)
      resolve(msg)
    }
    ws.addEventListener('message', onMessage)
    ws.send(JSON.stringify({ id, method, params }))
  })
}

await rpc('Page.enable')

const cases = [
  { i: 0, scene: 'feiyi', findings: 12, replay: true },
  { i: 1, scene: 'feiyi', findings: 3, replay: false },
  { i: 2, scene: 'laozihao', findings: 3, replay: false },
  { i: 3, scene: 'other', findings: 0, replay: false }
]

let failed = 0
for (const c of cases) {
  await rpc('Page.navigate', { url: `${pageUrl}?sample=${c.i}` })
  await sleep(1800)
  const expr = `JSON.stringify({
    active: document.querySelector('.scene.is-active')?.dataset.scene || '',
    findings: document.querySelectorAll('.finding').length,
    badge: (document.querySelector('.result-head') || {}).innerText || ''
  })`
  const res = await rpc('Runtime.evaluate', { expression: expr, returnByValue: true })
  const value = JSON.parse(res.result?.result?.value || '{}')
  const replay = /真实模型回放/.test(value.badge || '')
  const ok = value.active === c.scene && value.findings === c.findings && replay === c.replay
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'} sample=${c.i} scene=${value.active} findings=${value.findings} replay=${replay}`)
}

ws.close()
proc.kill()
await sleep(600)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch { /* Chrome 子进程可能仍占用，临时目录可忽略 */ }
process.exit(failed ? 1 : 0)
