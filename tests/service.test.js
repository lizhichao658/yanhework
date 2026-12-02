import { describe, it, expect, afterEach, vi } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { once } from 'node:events'
import net from 'node:net'
import cfg from '../server/config.cjs'
import ark from '../server/ark.cjs'
import budget from '../server/budget.cjs'
import api from '../server/index.cjs'
import workflow from '../miniprogram/utils/review-workflow.js'

const { readConfig } = cfg
const { buildRequest, normalizeResult, runAudit } = ark
const { BudgetLedger } = budget
const { createService, validateInput } = api
const dirs = []
const servers = []
function temp() { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yanhe-budget-test-')); dirs.push(dir); return dir }
const plain = () => ({ extractedText: '', summary: '已检查给定文本', findings: [], manualChecks: [], suggestions: [], rewrittenText: '', platforms: { xhs: '', douyin: '', wechat: '' } })
const input = () => ({ text: '手作糕点欢迎品尝', scene: 'laozihao', analysis: { ok: true, violations: [] } })
const enabled = () => readConfig({ ARK_KEY_TYPE: 'payg', ARK_API_KEY: 'test-only-not-a-real-key' })
afterEach(async () => {
  for (const server of servers.splice(0)) { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)) }
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('ordinary Ark configuration and safe response handling', () => {
  it('classifies an aborted response body as model timeout and never retries it', async () => {
    vi.useFakeTimers()
    try {
      let calls = 0; let observedSignal
      const pending = runAudit(input(), { ...enabled(), timeoutMs: 20 }, { fetch: async (url, options) => {
        calls++; observedSignal = options.signal
        return { ok: true, json: () => new Promise((resolve, reject) => options.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true })) }
      } })
      const checked = expect(pending).rejects.toMatchObject({ code: 'MODEL_TIMEOUT' })
      await vi.advanceTimersByTimeAsync(20)
      await checked
      expect(observedSignal.aborted).toBe(true)
      expect(calls).toBe(1)
    } finally { vi.useRealTimers() }
  })
  it('does not treat an Agent Plan key or endpoint as ordinary application API access', () => {
    expect(readConfig({ ARK_API_KEY: 'placeholder', ARK_KEY_TYPE: 'agent_plan' }).configured).toBe(false)
    expect(readConfig({ ARK_API_KEY: 'placeholder' }).configured).toBe(false)
    expect(() => readConfig({ ARK_BASE_URL: 'https://ark.cn-beijing.volces.com/api/plan/v3' })).toThrow('Agent Plan')
  })
  it('requires a separate access token before binding outside loopback', () => {
    expect(() => readConfig({ YANHE_HOST: '0.0.0.0' })).toThrow('访问口令')
    expect(() => readConfig({ ARK_API_KEY: 'test-only-shared-token', YANHE_ACCESS_TOKEN: 'test-only-shared-token' })).toThrow('不同')
  })
  it('cannot exceed the authorized development budget or silently use a different priced model', () => {
    expect(() => readConfig({ REVIEW_BUDGET_CNY: '31' })).toThrow('30')
    expect(() => readConfig({ ARK_MODEL_TEXT: 'doubao-seed-2-1-pro-260915' })).toThrow('预算')
  })
  it('uses raw base64 for audio and a data URI for video, never embedding the Key in model inputs', () => {
    const config = enabled()
    const audio = buildRequest({ ...input(), asset: { type: 'audio', name: 'x.mp3', data: 'AAAA', mimeType: 'audio/wav' } }, config)
    expect(audio.messages[1].content[1]).toEqual({ type: 'input_audio', input_audio: { data: 'AAAA', format: 'wav' } })
    const video = buildRequest({ ...input(), asset: { type: 'video', name: 'x.mp4', data: 'AAAA', mimeType: 'video/mp4' } }, config)
    expect(video.messages[1].content[1].video_url).toMatchObject({ url: 'data:video/mp4;base64,AAAA', fps: 1 })
    expect(JSON.stringify(video)).not.toContain(config.apiKey)
  })
  it('attaches law context to local review input so the model sees the cited articles', () => {
    const parsed = validateInput({ text: '本店荣获国家级认证', scene: 'laozihao' })
    expect(parsed.analysis.violations.length).toBeGreaterThan(0)
    expect(parsed.lawContext.articles.length).toBeGreaterThan(0)
    expect(parsed.lawContext.articles[0].text.length).toBeGreaterThan(10)
  })

  it('validates missing fields instead of accepting syntactically valid but unusable JSON', () => {
    expect(() => normalizeResult({ summary: '通过' }, input(), enabled())).toThrow('字段')
    expect(() => normalizeResult({ ...plain(), summary: '   ' }, input(), enabled())).toThrow('摘要')
  })
  it('forces media coverage partial and does not trust model time/box hints as exact evidence', () => {
    const raw = plain()
    raw.findings.push({ title: '需要核验', reason: '缺少材料', riskLevel: 'medium', quote: '第一', locationHint: '00:12', suggestion: '补依据' })
    const result = normalizeResult(raw, { ...input(), asset: { type: 'video', hasAudio: false } }, enabled())
    expect(result.coverage).toBe('partial')
    expect(result.coverageDetails.audio).toBe('not_applicable')
    expect(result.findings[0].location.type).toBe('wholeAsset')
    expect(result.manualChecks.some((item) => item.reasonCode === 'MODEL_EXTRACTION_REVIEW')).toBe(true)
  })
  it('does not confuse an undecodable audio track with a video that has no audio', () => {
    const result = normalizeResult(plain(), { ...input(), asset: { type: 'video', hasAudio: true, audioDecodable: false } }, enabled())
    expect(result.coverageDetails.audio).toBe('not_verified')
    expect(result.manualChecks.some((item) => item.reasonCode === 'AUDIO_DECODE_FAILED')).toBe(true)
  })
  it('turns a hallucinated replacement reference into manual verification', () => {
    const raw = plain()
    raw.suggestions.push({ violationId: 'not-a-real-hit', original: '不存在', replacement: '改写', reason: '说明' })
    const result = normalizeResult(raw, input(), enabled())
    expect(result.suggestions).toEqual([])
    expect(result.manualChecks[0].reasonCode).toBe('INVALID_AI_REFERENCE')
  })
  it('keeps generated product facts pending even if the model returns no risk findings', () => {
    const raw = { ...plain(), rewrittenText: '手作糕点，多款口味可选。' }
    const result = normalizeResult(raw, input(), enabled())
    expect(result.manualChecks.some(item => item.reasonCode === 'AI_GENERATED_FACT_REVIEW')).toBe(true)
    const session = workflow.attachProvider(workflow.createSession({ text: input().text, scene: input().scene, analysis: { ok: true, violations: [] } }), result)
    expect(workflow.deriveStatus(session).canConfirm).toBe(false)
    expect(session.draftText).toBe(input().text)
  })
  it('requires fact review for platform-only generation and loads the actual selected prompt version', () => {
    const result = normalizeResult({ ...plain(), platforms: { xhs: '多款口味欢迎购买', douyin: '', wechat: '' } }, input(), enabled())
    expect(result.manualChecks.some(item => item.reasonCode === 'AI_GENERATED_FACT_REVIEW')).toBe(true)
    const request = buildRequest(input(), enabled())
    expect(request.messages[0].content).toContain('audit-v2')
    expect(request.messages[0].content).toContain('不能推断')
  })
  it('does not call a network when ordinary API access is not configured', async () => {
    let called = false
    await expect(runAudit(input(), readConfig({}), { fetch: () => { called = true } })).rejects.toMatchObject({ code: 'MODEL_NOT_CONFIGURED' })
    expect(called).toBe(false)
  })
  it('rejects truncated AI output and never leaks provider bodies into an error', async () => {
    await expect(runAudit(input(), enabled(), { fetch: async () => ({ ok: true, json: async () => ({ choices: [{ finish_reason: 'length', message: { content: JSON.stringify(plain()) } }] }) }) })).rejects.toMatchObject({ code: 'INVALID_AI_OUTPUT' })
    let bodyRead = false
    try { await runAudit(input(), enabled(), { fetch: async () => ({ ok: false, status: 403, json: () => { bodyRead = true; return { credential: 'private' } } }) }) }
    catch (error) { expect(error.message).not.toContain('private'); expect(error.code).toBe('MODEL_ACCESS_DENIED') }
    expect(bodyRead).toBe(false)
  })
  it('accepts a complete structured response with usage for budget reconciliation', async () => {
    const result = await runAudit(input(), enabled(), { fetch: async () => ({ ok: true, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(plain()) } }], usage: { prompt_tokens: 100, completion_tokens: 50, prompt_tokens_details: { audio_tokens: 10 } } }) }) })
    expect(result.coverage).toBe('completed_for_declared_scope')
    expect(result.usage).toEqual({ promptTokens: 100, completionTokens: 50, audioTokens: 0 })
  })
})

describe('budget accounting survives restarts and uncertain failures', () => {
  it('reserves before a call, keeps unknown charges, and reloads instead of resetting on restart', () => {
    const file = path.join(temp(), 'budget.jsonl')
    const first = new BudgetLedger(file, 13)
    first.reserve('video')
    const second = new BudgetLedger(file, 13)
    expect(second.summary().remainingCny).toBe(0)
    expect(() => second.reserve('text')).toThrow('预算')
  })
  it('reconciles valid actual token use and leaves reservation if use is missing', () => {
    const ledger = new BudgetLedger(path.join(temp(), 'budget.jsonl'), 30)
    const id = ledger.reserve('audio')
    ledger.settle(id, {})
    expect(ledger.used()).toBe(13)
    ledger.settle(id, { promptTokens: 1000, audioTokens: 100, completionTokens: 500 })
    expect(ledger.used()).toBeCloseTo(0.00327, 7)
  })
  it('does not refund uncertain prompt usage or a missing audio-token breakdown', () => {
    const ledger = new BudgetLedger(path.join(temp(), 'budget.jsonl'), 30)
    const id = ledger.reserve('audio')
    const result = normalizeResult(plain(), { ...input(), asset: { type: 'audio', hasAudio: true } }, enabled(), { prompt_tokens: 1000, completion_tokens: 50 })
    expect(result.usage.audioTokens).toBe(null)
    ledger.settle(id, result.usage)
    expect(ledger.used()).toBe(13)
    ledger.settle(id, { promptTokens: null, completionTokens: 50, audioTokens: null })
    expect(ledger.used()).toBe(13)
  })
  it('fails closed on a corrupt budget journal', () => {
    const file = path.join(temp(), 'budget.jsonl'); fs.writeFileSync(file, '{bad journal}')
    expect(() => new BudgetLedger(file, 30)).toThrow()
  })
})

describe('HTTP integration without any real model call', () => {
  async function start(config) {
    const service = createService({ config: { ...config, runtimeDir: temp() } })
    const server = service.server
    servers.push(server); server.listen(0, '127.0.0.1'); await once(server, 'listening')
    return 'http://127.0.0.1:' + server.address().port
  }
  it('returns honest health and a manual-fallback error for a missing ordinary API key', async () => {
    const base = await start(readConfig({ ARK_KEY_TYPE: 'agent_plan', ARK_API_KEY: 'not-a-real-key' }))
    const health = await (await fetch(base + '/api/health')).json()
    expect(health.configured).toBe(false)
    expect(JSON.stringify(health)).not.toContain('not-a-real-key')
    const response = await fetch(base + '/api/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: '测试文案', scene: 'feiyi' }) })
    expect(response.status).toBe(503)
    expect((await response.json()).error.code).toBe('AGENT_PLAN_KEY_NOT_SUPPORTED')
  })
  it('rejects empty and too-long text before any model call', () => {
    expect(() => validateInput({ text: '' })).toThrow('输入')
    expect(() => validateInput({ text: '字'.repeat(3001) })).toThrow('3000')
  })
  it('returns an error for a malformed raw URL and remains usable afterward', async () => {
    const base = await start(readConfig({}))
    const port = Number(new URL(base).port)
    const raw = await new Promise((resolve, reject) => {
      const socket = net.connect(port, '127.0.0.1')
      let data = ''
      socket.on('connect', () => socket.write('GET http://[ HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n'))
      socket.on('data', (chunk) => { data += chunk })
      socket.on('end', () => resolve(data)); socket.on('error', reject)
    })
    expect(raw).toContain('400')
    expect((await fetch(base + '/api/health')).status).toBe(200)
  })
})

