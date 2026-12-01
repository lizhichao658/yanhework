import { describe, it, expect, afterEach } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { once } from 'node:events'
import cfg from '../server/config.cjs'
import budget from '../server/budget.cjs'
import api from '../server/index.cjs'

const { readConfig } = cfg
const { BudgetLedger } = budget
const { createService } = api
const dirs = []
const servers = []
function temp() { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yanhe-demo-test-')); dirs.push(dir); return dir }
const web = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', 'web')
const result = () => ({
  extractedText: '手作糕点欢迎品尝',
  summary: '已完成当前声明范围的文字检查。',
  findings: [{ id: 'AI-F1', title: '绝对化用语', reason: '“第一”属于无法证实的排名表述。', riskLevel: 'high', quote: '全市第一', suggestion: '改为可核验的表述', lawRef: '广告法第九条' }],
  manualChecks: [{ reasonCode: 'FACT_REVIEW', title: '核对原文', reason: '需人工对照原件', action: '逐条核验' }],
  suggestions: [], rewrittenText: '', platforms: { xhs: '小红书稿', douyin: '', wechat: '' },
  usage: { promptTokens: 1000, completionTokens: 500, audioTokens: 0 }
})
async function start(options = {}) {
  const config = readConfig({ ARK_KEY_TYPE: 'payg', ARK_API_KEY: 'test-only-not-real' })
  const service = createService({
    config: { ...config, runtimeDir: temp(), webDir: web },
    audit: async () => result(),
    demo: { enabled: true, dailyBudgetCny: 1, perIp: 2, origin: '' },
    ...options
  })
  const server = service.server
  servers.push(server)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return 'http://127.0.0.1:' + server.address().port
}
afterEach(async () => {
  for (const server of servers.splice(0)) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)) }
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('public H5 demo endpoint', () => {
  it('exposes health and a text-only review without requiring the service token', async () => {
    const base = await start()
    const health = await (await fetch(base + '/api/demo/health')).json()
    expect(health).toMatchObject({ ok: true, enabled: true, perIp: 2 })
    const response = await fetch(base + '/api/demo/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: '手作糕点欢迎品尝', scene: 'laozihao' }) })
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.ok).toBe(true)
    expect(body.result.findings[0].quote).toBe('全市第一')
    expect(body.demo.remainingCny).toBeCloseTo(0.99785, 6)
  })
  it('limits repeat calls per IP and rejects media or overlong text', async () => {
    const base = await start()
    const post = (payload) => fetch(base + '/api/demo/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
    await post({ text: '第一段' })
    await post({ text: '第二段' })
    const limited = await post({ text: '第三段' })
    expect(limited.status).toBe(429)
    expect((await limited.json()).error.code).toBe('DEMO_RATE_LIMIT')
    const base2 = await start()
    const media = await fetch(base2 + '/api/demo/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: '文字', asset: { type: 'image' } }) })
    expect(media.status).toBe(400)
    expect((await media.json()).error.code).toBe('UNSUPPORTED_MEDIA')
    const overlong = await fetch(base2 + '/api/demo/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: '字'.repeat(1501) }) })
    expect(overlong.status).toBe(400)
  })
  it('keeps the token-protected review endpoint separate from the demo', async () => {
    const base = await start({ config: { ...readConfig({ ARK_KEY_TYPE: 'payg', ARK_API_KEY: 'test-only-not-real' }), runtimeDir: temp(), webDir: web, accessToken: 'a'.repeat(24) } })
    const denied = await fetch(base + '/api/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: '测试' }) })
    expect(denied.status).toBe(401)
    const allowed = await fetch(base + '/api/review', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-yanhe-token': 'a'.repeat(24) }, body: JSON.stringify({ text: '测试' }) })
    expect(allowed.status).toBe(200)
    const demo = await fetch(base + '/api/demo/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: '测试' }) })
    expect(demo.status).toBe(200)
  })
  it('serves the H5 shell with a self-only CSP and allows same-origin CORS', async () => {
    const base = await start()
    const page = await fetch(base + '/')
    expect(page.status).toBe(200)
    expect(page.headers.get('content-security-policy')).toContain("default-src 'self'")
    const html = await page.text()
    expect(html).toContain('言合')
    expect((await fetch(base + '/app.js')).status).toBe(200)
    expect((await fetch(base + '/style.css')).status).toBe(200)
    const preflight = await fetch(base + '/api/demo/review', { method: 'OPTIONS', headers: { Origin: 'http://127.0.0.1:5173' } })
    expect(preflight.status).toBe(204)
    expect(preflight.headers.get('access-control-allow-origin')).toBe('http://127.0.0.1:5173')
    const blocked = await fetch(base + '/', { headers: { Origin: 'https://evil.example' } })
    expect(blocked.status).toBe(403)
  })
})
