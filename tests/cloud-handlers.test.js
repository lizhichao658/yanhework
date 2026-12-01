import { describe, it, expect } from 'vitest'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { createHandlers } = require('../server/cloud-handlers.cjs')
const { createCloudStore, CLAIM_TTL_MS } = require('../server/cloud-store.cjs')
const { createCaseRepo } = require('../server/cloud-cases.cjs')
const { readCloudConfig } = require('../server/cloud-config.cjs')
const { createDatabaseAdapter } = require('../server/cloud-database.cjs')

function database() {
  let tables = new Map(); let tail = Promise.resolve()
  const get = (map, c, id) => structuredClone(map.get(c)?.get(id) || null)
  return {
    get: async (c, id) => get(tables, c, id),
    find: async (c, query, limit) => [...(tables.get(c)?.values() || [])].filter(v => Object.entries(query).every(([k, x]) => v[k] === x)).sort((a, b) => a.createdAt - b.createdAt).slice(0, limit).map(v => structuredClone(v)),
    transaction(fn) {
      const operation = tail.then(async () => {
        const copy = structuredClone(tables)
        const result = await fn({ get: async (c, id) => get(copy, c, id), set: async (c, id, value) => { if (!copy.has(c)) copy.set(c, new Map()); copy.get(c).set(id, structuredClone(value)) } })
        tables = copy; return result
      })
      tail = operation.catch(() => {}); return operation
    }
  }
}
const result = () => ({ model: 'doubao-seed-2-1-lite-260915', promptVersion: 'audit-v2', summary: '合成测试响应，无真实模型调用', coverage: 'partial', findings: [], manualChecks: [], suggestions: [], platforms: { xhs: '', douyin: '', wechat: '' }, usage: { promptTokens: 1000, completionTokens: 100, audioTokens: 0 } })
async function harness(extra = {}) {
  let at = 1000000
  extra = { now: () => at, ...extra }
  const db = database()
  const config = readCloudConfig({ ARK_KEY_TYPE: 'payg', ARK_API_KEY: 'test-only-not-a-real-key', YANHE_ALLOWED_OPENIDS: 'owner_A', YANHE_AI_ENABLED: '1', YANHE_SCHEDULER_READY: '1', YANHE_ENABLE_ADMIN_BOOTSTRAP: '1' })
  const store = createCloudStore({ db, envId: config.envId, now: () => at })
  const caseRepo = createCaseRepo({ db, now: () => at })
  await store.initialize({ limitCny: 30, accountedCny: 0.122878 })
  const state = { caller: { OPENID: 'owner_A', APPID: config.appId, ENV: config.envId }, audits: 0, downloads: 0, deletes: 0 }
  const handlers = createHandlers({ config, store, caseRepo, getIdentity: () => state.caller, probeBinary: async () => true, probeWorker: async () => ({ ok: true, configured: true }), downloadFile: async () => { state.downloads++; return Buffer.from('ABC') }, deleteFile: async () => { state.deletes++ }, inspect: async asset => ({ ...asset, bytes: 3, hasAudio: false }), audit: async () => { state.audits++; return result() }, baseline: { envId: config.envId, baselineId: 'reviewed-baseline', limitCny: 30, accountedCny: 0.122878 }, ...extra })
  return { db, config, store, state, handlers, advance: ms => { at += ms } }
}
async function submit(app, suffix = 'a') {
  const response = await app.handlers.gateway({ action: 'submit', requestId: 'test-request-id-' + suffix, text: '虚构测试，欢迎了解。', scene: 'other' })
  expect(response.ok).toBe(true)
  return response.jobId
}

describe('cloud gateway and worker without cloud access or paid model calls', () => {
  it('reports a failed media component with safe diagnostics and no model call', async () => {
    const binaryError = { code: 'EACCES', errno: -13, signal: null, killed: false }
    const app = await harness({ probeBinary: async () => false, getBinaryError: () => binaryError })
    expect(await app.handlers.worker({ action: 'health' })).toMatchObject({ ok: true, configured: false, binaryReady: false, binaryError })
    expect(app.state.audits).toBe(0)
    expect((await app.store.summary()).accountedCny).toBe(0.122878)
  })
  it('clears the displayed media error after the component becomes ready', async () => {
    const app = await harness({ getBinaryError: () => ({ code: 'EACCES' }) })
    expect(await app.handlers.worker({ action: 'health' })).toMatchObject({ ok: true, configured: true, binaryReady: true, binaryError: null })
    expect(app.state.audits).toBe(0)
  })
  it('uses the supplied environment with no credentials embedded in public configuration', () => {
    const config = readCloudConfig({})
    expect(config.envId).toBe('cloud1-d2gbs3fy2a2f716a3')
    expect(config.allowedOpenids.size).toBe(0)
    expect(config.enabled).toBe(false)
    expect(config.ark.configured).toBe(false)
  })
  it('exposes only the caller identity for setup and does not enable an unlisted caller', async () => {
    const app = await harness(); app.state.caller.OPENID = 'unlisted'
    const health = await app.handlers.gateway({ action: 'health', OPENID: 'owner_A' })
    expect(health).toMatchObject({ ok: true, allowed: false, configured: false, callerId: 'unlisted' })
    expect(JSON.stringify(health)).not.toContain('test-only-not-a-real-key')
    const response = await app.handlers.gateway({ action: 'submit', OPENID: 'owner_A', text: 'data' })
    expect(response.error.code).toBe('ACCESS_DENIED')
    expect(app.state.audits).toBe(0)
  })
  it('rejects an incorrect app or anonymous SDK requests even if the payload claims ownership', async () => {
    const app = await harness()
    expect(app.config.appId).toBe('wx69e2020322eeb528')
    for (const caller of [{}, { OPENID: 'owner_A', APPID: 'wx0000000000000000' }, { OPENID: 'owner_A', APPID: 'wx6ba3df49e326aaea' }]) {
      app.state.caller = caller
      expect((await app.handlers.gateway({ action: 'health', OPENID: 'owner_A' })).error.code).toBe('IDENTITY_REQUIRED')
    }
  })
  it('retrieves law articles for rule hits before calling the model', async () => {
    let captured = null
    const app = await harness({ audit: async (input) => { captured = input; return result() } })
    const created = await app.handlers.gateway({ action: 'submit', requestId: '11111111-2222-4333-8444-555555555555', text: '本店为全市销量第一，欢迎选购。', scene: 'laozihao' })
    expect(created.ok).toBe(true)
    const processed = await app.handlers.worker({ jobId: created.jobId })
    expect(processed.ok).toBe(true)
    expect(captured.lawContext).toBeTruthy()
    expect(captured.lawContext.articles.length).toBeGreaterThan(0)
    expect(captured.lawContext.articles[0].law).toBe('反不正当竞争法')
    expect(captured.lawContext.articles[0].sourceUrl).toMatch(/^https:\/\//)
  })


  it('submits idempotently, never executes a model in the gateway, and returns only owned job output', async () => {
    const app = await harness()
    const id = await submit(app)
    expect(await submit(app)).toBe(id)
    expect(app.state.audits).toBe(0)
    expect((await app.store.summary()).accountedCny).toBe(0.122878)
    const first = await app.handlers.worker({ jobId: id })
    expect(first).toMatchObject({ ok: true, status: 'completed' })
    await app.handlers.worker({ jobId: id })
    expect(app.state.audits).toBe(1)
    const status = await app.handlers.gateway({ action: 'status', jobId: id })
    expect(status.job.result.summary).toContain('合成测试')
    expect(status.job).not.toHaveProperty('owner')
    expect(status.job).not.toHaveProperty('text')
    expect(status.job).not.toHaveProperty('asset')
  })
  it('cannot inspect or process another owner job', async () => {
    const app = await harness(); const id = await submit(app)
    app.config.allowedOpenids.add('owner_B'); app.state.caller.OPENID = 'owner_B'
    expect((await app.handlers.gateway({ action: 'status', jobId: id })).error.code).toBe('JOB_NOT_FOUND')
    expect((await app.handlers.worker({ jobId: id })).error.code).toBe('JOB_NOT_FOUND')
    expect(app.state.audits).toBe(0)
  })
  it('returns known pending identities for a lost submit response without a second paid invocation', async () => {
    const app = await harness(); const id = await submit(app)
    const resumed = await app.handlers.gateway({ action: 'status', requestId: 'test-request-id-a' })
    expect(resumed.job.id).toBe(id)
    expect(resumed.job.status).toBe('queued')
    expect(app.state.audits).toBe(0)
  })
  it('releases the reservation for a definite pre-invocation media validation failure', async () => {
    const app = await harness({ inspect: async () => { throw Object.assign(new Error('测试文件无法解码'), { code: 'INVALID_MEDIA' }) } })
    const ticket = await app.handlers.gateway({ action: 'uploadTicket', asset: { type: 'image', name: 'test.png', size: 3, duration: null } })
    const created = await app.handlers.gateway({ action: 'submit', requestId: 'test-request-id-media', text: '', scene: 'other', asset: { ticketId: ticket.ticketId, fileID: 'cloud://' + app.config.envId + '.actualbucket/' + ticket.cloudPath, type: 'image', name: 'test.png', size: 3, duration: null } })
    const response = await app.handlers.worker({ jobId: created.jobId })
    expect(response.error.code).toBe('INVALID_MEDIA')
    expect(app.state.audits).toBe(0)
    expect(app.state.deletes).toBe(1)
    expect((await app.store.summary()).accountedCny).toBe(0.122878)
    expect((await app.store.getJob('owner_A', { jobId: created.jobId })).status).toBe('failed')
  })
  it('keeps unknown charges reserved and does not retry a timed out model', async () => {
    let audits = 0
    const app = await harness({ audit: async () => { audits++; throw Object.assign(new Error('模型超时，请人工核验'), { code: 'MODEL_TIMEOUT' }) } })
    const id = await submit(app)
    expect((await app.handlers.worker({ jobId: id })).error.code).toBe('MODEL_TIMEOUT')
    await app.handlers.worker({ jobId: id })
    expect(audits).toBe(1)
    expect((await app.store.summary()).accountedCny).toBeCloseTo(0.222878)
  })
  it('recovers an orphaned in-flight job via status even when there is no new queued work', async () => {
    const app = await harness(); const id = await submit(app)
    await app.store.claimJob(id, 'owner_A')
    app.advance(CLAIM_TTL_MS + 1)
    const response = await app.handlers.gateway({ action: 'status', jobId: id })
    expect(response.job.status).toBe('uncertain')
    expect((await app.store.summary()).accountedCny).toBeCloseTo(0.222878)
    expect(app.state.audits).toBe(0)
  })
  it('uses a provider timer to finish queued work but rejects a client pretending to be a timer', async () => {
    const app = await harness(); const id = await submit(app)
    app.state.caller = { OPENID: 'intruder', APPID: app.config.appId }
    expect((await app.handlers.worker({ Type: 'Timer' })).error.code).toBe('ACCESS_DENIED')
    app.state.caller = { ENV: app.config.envId }
    expect((await app.handlers.worker({ Type: 'Timer' })).ok).toBe(true)
    expect((await app.store.getJob('owner_A', { jobId: id })).status).toBe('completed')
    expect(app.state.audits).toBe(1)
  })
  it('requires admin-only bootstrap and never replaces an existing budget', async () => {
    const app = await harness()
    const event = { action: 'initialize', confirmLocalStopped: true, baselineId: 'reviewed-baseline' }
    expect((await app.handlers.admin(event)).error.code).toBe('ACCESS_DENIED')
    app.state.caller = { ENV: app.config.envId }
    expect((await app.handlers.admin(event)).error.code).toBe('BUDGET_ALREADY_INITIALIZED')
    expect((await app.store.summary()).accountedCny).toBe(0.122878)
  })
  it('redacts raw SDK errors and runtime credentials from user-facing failures', async () => {
    const app = await harness({ probeWorker: async () => { throw new Error('INTERNAL-SECRET-THAT-MUST-NOT-BE-RETURNED') } })
    const health = await app.handlers.gateway({ action: 'health' })
    expect(health.configured).toBe(false)
    expect(JSON.stringify(health)).not.toContain('INTERNAL-SECRET')
  })
  it('cannot accept work before a scheduler is confirmed', async () => {
    const app = await harness(); app.config.schedulerReady = false
    const response = await app.handlers.gateway({ action: 'submit', requestId: 'test-request-schedule', text: '虚构测试', scene: 'other' })
    expect(response.error.code).toBe('CLOUD_NOT_READY')
    expect(await app.store.findQueued()).toEqual([])
    expect(app.state.audits).toBe(0)
  })
  it('does not repeat a paid call when persisting its result is unavailable', async () => {
    const app = await harness(); const id = await submit(app)
    app.store.finishJob = async () => { throw new Error('database unavailable') }
    expect((await app.handlers.worker({ jobId: id })).ok).toBe(false)
    await app.handlers.worker({ jobId: id })
    expect(app.state.audits).toBe(1)
    app.advance(CLAIM_TTL_MS + 1)
    const status = await app.handlers.gateway({ action: 'status', jobId: id })
    expect(status.job.status).toBe('uncertain')
    expect((await app.store.summary()).accountedCny).toBeCloseTo(0.222878)
  })
})

describe('verified wx-server-sdk database adapter contract', () => {
  it('uses document {data} writes and passes transaction callback returns through unchanged', async () => {
    const writes = []
    const source = { collection: name => ({ doc: id => ({ get: async () => ({ data: id === 'missing' ? null : { _id: id, name } }), set: async options => { expect(Object.keys(options)).toEqual(['data']); writes.push(options.data) } }), where: () => ({ orderBy: () => ({ limit: () => ({ get: async () => ({ data: [] }) }) }) }) }) }
    const adapter = createDatabaseAdapter({ ...source, runTransaction: callback => callback(source) })
    expect(await adapter.get('c', 'missing')).toBe(null)
    expect(await adapter.get('c', 'id')).toEqual({ _id: 'id', name: 'c' })
    expect(await adapter.transaction(async tx => { await tx.set('c', 'id', { _id: 'id', amount: 1 }); return 'committed' })).toBe('committed')
    expect(writes).toEqual([{ amount: 1 }])
  })
  it('does not interpret a failed database read as a missing document', async () => {
    const adapter = createDatabaseAdapter({ collection: () => ({ doc: () => ({ get: async () => { throw new Error('database unavailable') } }) }) })
    await expect(adapter.get('c', 'id')).rejects.toThrow('unavailable')
  })
})

describe('60-second cloud worker processing window and accounting', () => {
  async function submitImage(app, suffix) {
    const ticket = await app.handlers.gateway({ action: 'uploadTicket', asset: { type: 'image', name: 'test.png', size: 3, duration: null } })
    expect(ticket.ok).toBe(true)
    const submitted = await app.handlers.gateway({ action: 'submit', requestId: 'test-request-window-' + suffix, text: '', scene: 'other', asset: { ticketId: ticket.ticketId, fileID: 'cloud://' + app.config.envId + '.actualbucket/' + ticket.cloudPath, type: 'image', name: 'test.png', size: 3, duration: null } })
    expect(submitted.ok).toBe(true)
    return submitted.jobId
  }

  it('caps cloud model waiting without shortening local HTTP model waiting', () => {
    const { readConfig } = require('../server/config.cjs')
    expect(readConfig({}).timeoutMs).toBe(100000)
    expect(readCloudConfig({}).ark.timeoutMs).toBe(35000)
  })

  it('counts a slow claim against the model window rather than restarting the clock', async () => {
    let suppliedTimeout
    const app = await harness({ audit: async (_, modelConfig) => { suppliedTimeout = modelConfig.timeoutMs; return result() } })
    const id = await submit(app, 'slow-claim')
    const original = app.store.claimJob
    app.store.claimJob = async (...args) => { const claimed = await original(...args); app.advance(22000); return claimed }
    expect(await app.handlers.worker({ jobId: id })).toMatchObject({ ok: true, status: 'completed' })
    expect(suppliedTimeout).toBe(23000)
  })

  it('passes bounded media options and shrinks model waiting after download and inspection', async () => {
    let downloadOptions; let inspectionOptions; let suppliedTimeout
    const app = await harness({
      downloadFile: async (_, __, options) => { downloadOptions = options; app.advance(9000); return Buffer.from('ABC') },
      inspect: async (asset, options) => { inspectionOptions = options; app.advance(4000); return { ...asset, bytes: 3, hasAudio: false } },
      audit: async (_, modelConfig) => { suppliedTimeout = modelConfig.timeoutMs; return result() }
    })
    const id = await submitImage(app, 'media')
    const original = app.store.claimJob
    app.store.claimJob = async (...args) => { const claimed = await original(...args); app.advance(5000); return claimed }
    expect(await app.handlers.worker({ jobId: id })).toMatchObject({ ok: true, status: 'completed' })
    expect(downloadOptions.timeoutMs).toBeGreaterThan(0)
    expect(downloadOptions.timeoutMs).toBeLessThanOrEqual(10000)
    expect(inspectionOptions.timeoutMs).toBeGreaterThan(0)
    expect(inspectionOptions.timeoutMs).toBeLessThanOrEqual(5000)
    expect(suppliedTimeout).toBe(27000)
  })

  it('releases a claim when less than one second remains before the invocation marker', async () => {
    let markers = 0
    const app = await harness()
    const id = await submit(app, 'before-marker')
    const claim = app.store.claimJob; const begin = app.store.beginInvocation
    app.store.claimJob = async (...args) => { const claimed = await claim(...args); app.advance(44001); return claimed }
    app.store.beginInvocation = async (...args) => { markers++; return begin(...args) }
    const response = await app.handlers.worker({ jobId: id })
    expect(response).toMatchObject({ ok: false, error: { code: 'CLOUD_WORKER_TIMEOUT' } })
    expect(markers).toBe(0)
    expect(app.state.audits).toBe(0)
    expect(await app.store.getJob('owner_A', { jobId: id })).toMatchObject({ status: 'failed', accountingState: 'released_before_invocation', accountedCny: 0 })
    expect((await app.store.summary()).accountedCny).toBe(0.122878)
    await app.handlers.worker({ jobId: id })
    expect(app.state.audits).toBe(0)
  })

  it('keeps the reservation when marker acknowledgement consumes the remaining window', async () => {
    const app = await harness()
    const id = await submit(app, 'after-marker')
    const original = app.store.beginInvocation
    app.store.beginInvocation = async (...args) => { const committed = await original(...args); app.advance(45000); return committed }
    expect(await app.handlers.worker({ jobId: id })).toMatchObject({ ok: false, error: { code: 'CLOUD_WORKER_TIMEOUT' } })
    expect(app.state.audits).toBe(0)
    const job = await app.store.getJob('owner_A', { jobId: id })
    expect(job).toMatchObject({ status: 'failed', accountingState: 'reserved', accountedCny: 0.1 })
    expect(job.invocationStartedAt).toBeTypeOf('number')
    expect((await app.store.summary()).accountedCny).toBeCloseTo(0.222878)
    await app.handlers.worker({ jobId: id })
    expect(app.state.audits).toBe(0)
    expect((await app.store.summary()).accountedCny).toBeCloseTo(0.222878)
  })

  it('includes timer queue reads in the processing window', async () => {
    let suppliedTimeout
    const app = await harness({ audit: async (_, modelConfig) => { suppliedTimeout = modelConfig.timeoutMs; return result() } })
    const id = await submit(app, 'timer-window')
    app.state.caller = { ENV: app.config.envId }
    const original = app.store.findQueued
    app.store.findQueued = async (...args) => { const queued = await original(...args); app.advance(20000); return queued }
    expect(await app.handlers.worker({ Type: 'Timer' })).toMatchObject({ ok: true, jobId: id, status: 'completed' })
    expect(suppliedTimeout).toBe(25000)
  })

  it('does not repeat a model request after its bounded waiting period expires', async () => {
    let audits = 0; let suppliedTimeout
    const app = await harness({ audit: async (_, modelConfig) => {
      audits++; suppliedTimeout = modelConfig.timeoutMs; app.advance(suppliedTimeout)
      throw Object.assign(new Error('模拟模型超时，需要人工核验'), { code: 'MODEL_TIMEOUT' })
    } })
    const id = await submit(app, 'bounded-model')
    expect(await app.handlers.worker({ jobId: id })).toMatchObject({ ok: false, error: { code: 'MODEL_TIMEOUT' } })
    expect(suppliedTimeout).toBe(35000)
    await app.handlers.worker({ jobId: id })
    expect(audits).toBe(1)
    expect(await app.store.getJob('owner_A', { jobId: id })).toMatchObject({ status: 'failed', accountingState: 'reserved' })
    expect((await app.store.summary()).accountedCny).toBeCloseTo(0.222878)
  })
})


describe('chat jobs share trusted identity, queue and accounting', () => {
  const payload=()=>require('../miniprogram/utils/chat-state').makeInput(require('../miniprogram/utils/review-workflow').createSession({text:'构造测试素材，欢迎了解。',scene:'other',analysis:{ok:true,violations:[]}}),'需要补充什么依据？')
  it('dispatches to chat only, with no media download and no audit invocation', async()=>{
    let calls=0
    const app=await harness({probeWorker:async()=>({ok:true,configured:true,chatPromptVersion:'chat-v1'}),chat:async input=>{calls++; expect(input.question).toContain('依据'); return {kind:'chat',model:'synthetic',promptVersion:'chat-v1',answer:'先核事实。',proposedDraft:'',usage:{promptTokens:1000,completionTokens:100,audioTokens:0}}}})
    const submitted=await app.handlers.gateway({action:'chat',requestId:'synthetic-chat-request-0001',chat:payload()})
    expect(submitted.ok).toBe(true)
    app.state.caller={ENV:app.config.envId}; expect((await app.handlers.worker({Type:'Timer'})).ok).toBe(true)
    expect(calls).toBe(1); expect(app.state.audits).toBe(0); expect(app.state.downloads).toBe(0)
    expect((await app.store.getJob('owner_A',{jobId:submitted.jobId})).result.kind).toBe('chat')
    expect((await app.store.summary()).chatAccountedCny).toBe(0.00107)
    await app.handlers.worker({Type:'Timer'}); expect(calls).toBe(1)
  })
  it('rejects chat when the worker is old or caller is not allowed',async()=>{
    const app=await harness()
    expect((await app.handlers.gateway({action:'chat',requestId:'synthetic-chat-request-0002',chat:payload()})).error.code).toBe('CLOUD_NOT_READY')
    app.state.caller.OPENID='unlisted'
    expect((await app.handlers.gateway({action:'chat',requestId:'synthetic-chat-request-0003',chat:payload()})).error.code).toBe('ACCESS_DENIED')
    expect(await app.store.findQueued()).toHaveLength(0)
  })
})

describe('cloud case library over the gateway', () => {
  const session = (id) => ({
    id, title: '构造案例', scene: 'feiyi', modality: 'text', revision: 2,
    originalText: '原始', draftText: '当前',
    provider: { status: 'completed' }, asset: { type: 'text' },
    platforms: { xhs: 'x', douyin: 'd', wechat: 'w' },
    manualTasks: [{ id: 't1', status: 'pending' }], findings: [], suggestions: [], events: []
  })
  it('saves, lists, reads and deletes without invoking the model or the queue', async () => {
    const app = await harness()
    const id = 'review-202612010000099-zzzzzz'
    const saved = await app.handlers.gateway({ action: 'cases.save', OPENID: 'owner_A', session: session(id) })
    expect(saved.ok).toBe(true)
    expect(saved.case).toMatchObject({ caseId: id, pendingCount: 1 })
    expect(app.state.audits).toBe(0)
    const list = await app.handlers.gateway({ action: 'cases.list', OPENID: 'owner_A' })
    expect(list.cases.map(item => item.caseId)).toContain(id)
    const got = await app.handlers.gateway({ action: 'cases.get', OPENID: 'owner_A', caseId: id })
    expect(got.session.draftText).toBe('当前')
    const deleted = await app.handlers.gateway({ action: 'cases.delete', OPENID: 'owner_A', caseId: id })
    expect(deleted.deleted).toBe(true)
    expect((await app.handlers.gateway({ action: 'cases.list', OPENID: 'owner_A' })).cases).toHaveLength(0)
    expect(await app.store.findQueued()).toHaveLength(0)
  })
  it('denies a caller that is not in the allowlist', async () => {
    const app = await harness()
    app.state.caller.OPENID = 'unlisted'
    const denied = await app.handlers.gateway({ action: 'cases.list', OPENID: 'owner_A' })
    expect(denied.error.code).toBe('ACCESS_DENIED')
  })
})
