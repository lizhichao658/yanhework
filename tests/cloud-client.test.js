import { describe, it, expect, afterEach, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { createHash } from 'node:crypto'

const root = path.resolve('miniprogram')
const CONFIG_KEY = 'yanhe.client.config.v2'
const PENDING_KEY = 'yanhe.cloud.pending.v1'
const env = 'cloud1-d2gbs3fy2a2f716a3'
const result = { model: 'synthetic-test-model', promptVersion: 'test-only', extractedText: '', summary: '合成测试结果，未调用模型', coverage: 'completed_for_declared_scope', findings: [], manualChecks: [], suggestions: [], platforms: { xhs: '', douyin: '', wechat: '' } }
const input = { text: '手作糕点欢迎品尝', scene: 'laozihao', asset: null }
const image = { type: 'image', name: '测试.png', size: 100, duration: null, path: '/tmp/test.png', mimeType: 'image/png' }

function harness(storage = new Map()) {
  const state = { calls: [], uploads: [], requests: [], reads: 0, statusCount: 0, page: null }
  const wx = {
    env: { USER_DATA_PATH: '/synthetic-test' },
    getStorageSync: key => storage.has(key) ? JSON.parse(JSON.stringify(storage.get(key))) : '',
    setStorageSync: (key, value) => storage.set(key, JSON.parse(JSON.stringify(value))),
    removeStorageSync: key => storage.delete(key),
    request(options) { state.requests.push(options); options.success({ statusCode: 200, data: options.method === 'GET' ? { ok: true, configured: true } : { ok: true, result } }) },
    getFileSystemManager: () => ({ readFile(options) { state.reads++; options.success({ data: 'QUJD' }) } }),
    showToast() {}, switchTab() {},
    cloud: {
      init: vi.fn(),
      uploadFile(options) { state.uploads.push(options); options.success({ fileID: 'cloud://synthetic/test.png' }) },
      callFunction(options) {
        state.calls.push(options)
        if (state.handler && state.handler(options) === true) return
        if (options.name === 'yanheWorker') { options.success({ result: { ok: true } }); return }
        const action = options.data.action
        if (action === 'health') options.success({ result: { ok: true, configured: true, ready: true, allowed: true, callerId: 'synthetic-caller', executionMode: 'cloud-jobs' } })
        if (action === 'uploadTicket') options.success({ result: { ok: true, ticketId: 'ticket-1', cloudPath: 'yanhe/test.png' } })
        if (action === 'submit') options.success({ result: { ok: true, jobId: 'job-1', status: 'queued' } })
        if (action === 'status') { state.statusCount++; options.success({ result: { ok: true, job: { id: 'job-1', status: 'completed', result } } }) }
      }
    }
  }
  if (!storage.has(CONFIG_KEY)) storage.set(CONFIG_KEY, { mode: 'cloud', cloudEnvId: env, baseUrl: 'http://127.0.0.1:8009', reviewer: '', accessToken: '' })
  const cache = new Map()
  function load(relative) {
    let file = path.isAbsolute(relative) ? relative : path.join(root, relative)
    if (!path.extname(file)) file += '.js'
    if (cache.has(file)) return cache.get(file).exports
    const module = { exports: {} }; cache.set(file, module)
    const source = fs.readFileSync(file, 'utf8')
    if (file.endsWith('.json')) { module.exports = JSON.parse(source); return module.exports }
    vm.runInNewContext(source, { module, exports: module.exports, require: value => load(path.resolve(path.dirname(file), value)), wx, Page: definition => { state.page = definition }, setTimeout, clearTimeout, Date, console }, { filename: file })
    return module.exports
  }
  function page(relative) {
    load(relative)
    const definition = state.page
    const current = { ...definition, data: JSON.parse(JSON.stringify(definition.data)), setData(value) { Object.assign(this.data, value) } }
    if (current.onLoad) current.onLoad()
    return current
  }
  return { wx, state, storage, load, page, ai: load('utils/ai-client.js'), config: load('utils/client-config.js') }
}

const actions = app => app.state.calls.filter(call => call.name === 'yanheGateway').map(call => call.data.action)
const pending = app => Object.values(app.storage.get(PENDING_KEY) || {})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

describe('cloud review transport with synthetic wx callbacks and no network', () => {
  it('defaults existing installations to local HTTP and preserves base64 and independent token behavior', async () => {
    const storage = new Map([[CONFIG_KEY, { baseUrl: 'http://127.0.0.1:8009', accessToken: 'synthetic-service-token' }]])
    const app = harness(storage)
    expect(app.config.getConfig().mode).toBe('local')
    await app.ai.health()
    expect(await app.ai.review({ ...input, asset: image })).toEqual(result)
    expect(app.state.calls).toHaveLength(0)
    expect(app.state.reads).toBe(1)
    expect(app.state.requests[0].url).toBe('http://127.0.0.1:8009/api/health')
    expect(app.state.requests[1]).toMatchObject({ url: 'http://127.0.0.1:8009/api/review', timeout: 120000, header: { 'x-yanhe-token': 'synthetic-service-token' }, data: { asset: { data: 'QUJD' } } })
  })

  it('initializes the selected cloud environment and exposes health without an HTTP request', async () => {
    const app = harness()
    expect(await app.ai.health()).toMatchObject({ ready: true, allowed: true, callerId: 'synthetic-caller', executionMode: 'cloud-jobs' })
    expect(app.wx.cloud.init).toHaveBeenCalledWith({ env })
    expect(app.state.calls[0]).toMatchObject({ name: 'yanheGateway', data: { action: 'health' }, config: { env } })
    expect(app.state.requests).toHaveLength(0)
  })

  it('uploads through storage and submits small metadata, retaining the receipt before submission', async () => {
    const app = harness()
    app.state.handler = options => {
      if (options.data.action === 'submit') {
        expect(pending(app)[0]).toMatchObject({ requestId: options.data.requestId, ticketId: 'ticket-1', fileID: 'cloud://synthetic/test.png', submitStarted: true })
        expect(JSON.stringify(pending(app))).not.toContain(input.text)
      }
    }
    expect(await app.ai.review({ ...input, asset: image })).toEqual(result)
    expect(app.state.reads).toBe(0)
    expect(app.state.uploads[0]).toMatchObject({ cloudPath: 'yanhe/test.png', filePath: image.path, config: { env } })
    expect(actions(app)).toEqual(['uploadTicket', 'submit', 'status'])
    const submitted = app.state.calls.find(call => call.data.action === 'submit').data
    expect(submitted.asset).toEqual({ ticketId: 'ticket-1', fileID: 'cloud://synthetic/test.png', type: 'image', name: image.name, size: 100, duration: null })
    expect(submitted.asset.path).toBeUndefined()
    expect(submitted.asset.data).toBeUndefined()
    expect(JSON.stringify(submitted).length).toBeLessThan(1024)
    expect(pending(app)).toEqual([])
  })

  it('polls queued and processing jobs without requiring a client worker invocation', async () => {
    vi.useFakeTimers()
    const app = harness()
    let count = 0
    app.state.handler = options => {
      if (options.name === 'yanheWorker') { options.fail({ errMsg: 'synthetic worker timeout' }); return true }
      if (options.data.action === 'status') { count++; options.success({ result: { ok: true, job: { id: 'job-1', status: count === 1 ? 'queued' : count === 2 ? 'processing' : 'completed', result: count === 3 ? result : undefined } } }); return true }
    }
    const review = app.ai.review(input)
    await vi.advanceTimersByTimeAsync(0)
    expect(count).toBe(1)
    await vi.advanceTimersByTimeAsync(1999); expect(count).toBe(1)
    await vi.advanceTimersByTimeAsync(1); expect(count).toBe(2)
    await vi.advanceTimersByTimeAsync(2000)
    expect(await review).toEqual(result)
    expect(actions(app).filter(action => action === 'submit')).toHaveLength(1)
    expect(app.state.calls.every(call => call.name === 'yanheGateway')).toBe(true)
  })

  it('recovers a lost submit response across page lifetimes by querying the original request before any new upload', async () => {
    const first = harness()
    first.state.handler = options => {
      if (options.data.action === 'submit') { options.fail({ errMsg: 'synthetic lost response after acceptance' }); return true }
    }
    await expect(first.ai.review({ ...input, asset: image })).rejects.toMatchObject({ code: 'CLOUD_NETWORK_ERROR' })
    const original = pending(first)[0]
    const canonical = JSON.stringify({ text: input.text, scene: input.scene, asset: { type: image.type, name: image.name, size: image.size, duration: null, path: image.path } })
    expect(original.fingerprint).toBe(createHash('sha256').update(canonical).digest('hex'))
    expect(original.jobId).toBe('')
    const reopened = harness(first.storage)
    expect(await reopened.ai.review({ ...input, asset: image })).toEqual(result)
    expect(actions(reopened)).toEqual(['status'])
    expect(reopened.state.calls[0].data).toEqual({ action: 'status', requestId: original.requestId })
    expect(reopened.state.uploads).toHaveLength(0)
    expect(pending(reopened)).toEqual([])
  })

  it('resubmits only after an explicit not-found status, using the same request and uploaded file', async () => {
    const first = harness()
    first.state.handler = options => { if (options.data.action === 'submit') { options.fail({}); return true } }
    await expect(first.ai.review({ ...input, asset: image })).rejects.toMatchObject({ code: 'CLOUD_NETWORK_ERROR' })
    const original = pending(first)[0]
    const reopened = harness(first.storage)
    reopened.state.handler = options => {
      if (options.data.action === 'status' && options.data.requestId) { options.success({ result: { ok: false, error: { code: 'JOB_NOT_FOUND', message: 'synthetic request not found' } } }); return true }
    }
    await reopened.ai.review({ ...input, asset: image })
    expect(actions(reopened)).toEqual(['status', 'submit', 'status'])
    expect(reopened.state.calls.find(call => call.data.action === 'submit').data).toMatchObject({ requestId: original.requestId, asset: { ticketId: original.ticketId, fileID: original.fileID } })
    expect(reopened.state.uploads).toHaveLength(0)
  })

  it('does not resubmit when the recovery status request fails or is uncertain', async () => {
    const first = harness()
    first.state.handler = options => { if (options.data.action === 'submit') { options.fail({}); return true } }
    await expect(first.ai.review(input)).rejects.toMatchObject({ code: 'CLOUD_NETWORK_ERROR' })
    const reopened = harness(first.storage)
    reopened.state.handler = options => { if (options.data.action === 'status') { options.fail({}); return true } }
    await expect(reopened.ai.review(input)).rejects.toMatchObject({ code: 'CLOUD_NETWORK_ERROR' })
    expect(actions(reopened)).toEqual(['status'])
    reopened.state.handler = options => { if (options.data.action === 'status') { options.success({ result: { ok: true, job: { id: 'job-1', status: 'uncertain' } } }); return true } }
    await expect(reopened.ai.review(input)).rejects.toMatchObject({ code: 'CLOUD_JOB_UNCERTAIN' })
    expect(pending(reopened)[0].uncertain).toBe(true)
    const again = harness(first.storage)
    again.state.handler = options => { options.success({ result: { ok: false, error: { code: 'JOB_NOT_FOUND' } } }); return true }
    await expect(again.ai.review(input)).rejects.toMatchObject({ code: 'CLOUD_JOB_UNCERTAIN' })
    expect(actions(again)).toEqual(['status'])
  })

  it('does not invoke the worker when submission already reports an uncertain job', async () => {
    const app = harness()
    app.state.handler = options => { if (options.data.action === 'submit') { options.success({ result: { ok: true, jobId: 'job-1', status: 'uncertain' } }); return true } }
    await expect(app.ai.review(input)).rejects.toMatchObject({ code: 'CLOUD_JOB_UNCERTAIN' })
    expect(app.state.calls.every(call => call.name === 'yanheGateway')).toBe(true)
    expect(pending(app)[0]).toMatchObject({ jobId: 'job-1', uncertain: true })
  })

  it('never reuses a receipt after the text or selected media changes', async () => {
    const app = harness()
    app.state.handler = options => { if (options.data.action === 'submit') { options.fail({}); return true } }
    await expect(app.ai.review({ ...input, asset: image })).rejects.toMatchObject({ code: 'CLOUD_NETWORK_ERROR' })
    await expect(app.ai.review({ ...input, text: '另一份当前稿', asset: image })).rejects.toMatchObject({ code: 'CLOUD_NETWORK_ERROR' })
    await expect(app.ai.review({ ...input, asset: { ...image, path: '/tmp/reselected.png' } })).rejects.toMatchObject({ code: 'CLOUD_NETWORK_ERROR' })
    const submissions = app.state.calls.filter(call => call.data.action === 'submit')
    expect(new Set(submissions.map(call => call.data.requestId)).size).toBe(3)
    expect(pending(app)).toHaveLength(3)
    expect(app.state.uploads).toHaveLength(3)
  })

  it('deduplicates simultaneous same-input reviews in one runtime', async () => {
    const app = harness()
    const [first, second] = await Promise.all([app.ai.review(input), app.ai.review(input)])
    expect(first).toEqual(result); expect(second).toEqual(result)
    expect(actions(app).filter(action => action === 'submit')).toHaveLength(1)
  })

  it('clears a definitive failed receipt and lets the existing page create manual work', async () => {
    const app = harness()
    app.state.handler = options => { if (options.data.action === 'status') { options.success({ result: { ok: true, job: { id: 'job-1', status: 'failed', error: { code: 'MODEL_NOT_CONFIGURED', message: '合成模型未配置' } } } }); return true } }
    const page = app.page('pages/check/index.js')
    page.onTextInput({ detail: { value: input.text } })
    await page.runAI()
    expect(page.data.session.provider).toMatchObject({ status: 'failed', code: 'MODEL_NOT_CONFIGURED' })
    expect(page.data.manualTasks.some(task => task.reasonCode === 'AI_SERVICE_FAILED')).toBe(true)
    expect(page.data.status.canConfirm).toBe(false)
    expect(pending(app)).toEqual([])
  })

  it('stops each gateway call at 15 seconds and preserves the request receipt', async () => {
    vi.useFakeTimers()
    const app = harness()
    app.state.handler = options => options.data.action === 'submit'
    const review = app.ai.review(input)
    const rejection = expect(review).rejects.toMatchObject({ code: 'CLOUD_CALL_TIMEOUT' })
    await vi.advanceTimersByTimeAsync(15000)
    await rejection
    expect(pending(app)[0]).toMatchObject({ submitStarted: true, jobId: '' })
    expect(actions(app)).toEqual(['submit'])
  })

  it('stops polling after 210 seconds and keeps the job for a safe later retry', async () => {
    vi.useFakeTimers()
    const app = harness()
    app.state.handler = options => { if (options.data.action === 'status') { options.success({ result: { ok: true, job: { id: 'job-1', status: 'processing' } } }); return true } }
    const rejection = expect(app.ai.review(input)).rejects.toMatchObject({ code: 'CLOUD_JOB_TIMEOUT' })
    await vi.advanceTimersByTimeAsync(210000)
    await rejection
    expect(pending(app)[0]).toMatchObject({ jobId: 'job-1', submitStarted: true })
    expect(actions(app).filter(action => action === 'submit')).toHaveLength(1)
  })

  it('turns upload failure into a manual error before any submit and never reads base64', async () => {
    const app = harness()
    app.wx.cloud.uploadFile = options => options.fail({})
    await expect(app.ai.review({ ...input, asset: image })).rejects.toMatchObject({ code: 'CLOUD_UPLOAD_FAILED' })
    expect(actions(app)).toEqual(['uploadTicket'])
    expect(app.state.reads).toBe(0)
    expect(pending(app)[0].submitStarted).toBe(false)
  })

  it.each([
    [{ ...input, scene: 'unknown' }, 'INVALID_INPUT'],
    [{ ...input, text: '字'.repeat(3001) }, 'INVALID_INPUT'],
    [{ ...input, text: '' }, 'INVALID_INPUT'],
    [{ ...input, asset: { ...image, path: '' } }, 'MEDIA_MISSING'],
    [{ ...input, asset: { ...image, size: -1 } }, 'MEDIA_TOO_LARGE'],
    [{ ...input, asset: { ...image, size: '100' } }, 'MEDIA_TOO_LARGE'],
    [{ ...input, asset: { ...image, size: 9 * 1024 * 1024 } }, 'MEDIA_TOO_LARGE'],
    [{ ...input, asset: { ...image, duration: -1 } }, 'MEDIA_METADATA_FAILED'],
    [{ ...input, asset: { ...image, type: 'video', duration: 61 } }, 'MEDIA_TOO_LONG'],
    [{ ...input, asset: { ...image, name: '' } }, 'MEDIA_METADATA_FAILED']
  ])('rejects invalid client fields without submitting: %j', async (payload, code) => {
    const app = harness()
    await expect(app.ai.review(payload)).rejects.toMatchObject({ code })
    expect(app.state.calls).toHaveLength(0)
  })

  it('refuses to submit when pending storage cannot be read or written', async () => {
    const app = harness()
    app.wx.setStorageSync = () => { throw new Error('synthetic full storage') }
    await expect(app.ai.review(input)).rejects.toMatchObject({ code: 'PENDING_STORAGE_FAILED' })
    expect(app.state.calls).toHaveLength(0)
    app.wx.getStorageSync = key => { if (key === PENDING_KEY) throw new Error('synthetic unavailable storage'); return { mode: 'cloud', cloudEnvId: env } }
    await expect(app.ai.review(input)).rejects.toMatchObject({ code: 'PENDING_STORAGE_FAILED' })
    expect(app.state.calls).toHaveLength(0)
  })

  it('fails closed when an existing receipt is malformed instead of creating a new request', async () => {
    const app = harness()
    app.state.handler = options => { if (options.data.action === 'submit') { options.fail({}); return true } }
    await expect(app.ai.review(input)).rejects.toMatchObject({ code: 'CLOUD_NETWORK_ERROR' })
    const key = Object.keys(app.storage.get(PENDING_KEY))[0]
    app.storage.set(PENDING_KEY, { [key]: null })
    const reopened = harness(app.storage)
    await expect(reopened.ai.review(input)).rejects.toMatchObject({ code: 'PENDING_STORAGE_FAILED' })
    expect(reopened.state.calls).toHaveLength(0)
  })

  it('rejects malformed task responses without deleting an unresolved receipt', async () => {
    const app = harness()
    app.state.handler = options => { if (options.data.action === 'status') { options.success({ result: { ok: true, job: { id: 'another-job', status: 'completed', result } } }); return true } }
    await expect(app.ai.review(input)).rejects.toMatchObject({ code: 'INVALID_JOB' })
    expect(pending(app)[0].jobId).toBe('job-1')
  })

  it('shows cloud setup and caller identity only in settings, without persisting it', async () => {
    const app = harness()
    const page = app.page('pages/about/index.js'); page.onShow()
    expect(page.data.cloudEnvId).toBe(env)
    await page.testConnection()
    expect(page.data.serviceLabel).toBe('已连接 · 云审核已就绪')
    expect(page.data.callerId).toBe('synthetic-caller')
    expect(page.data.allowlistHint).toContain('白名单')
    expect(JSON.stringify([...app.storage.values()])).not.toContain('synthetic-caller')
    page.onModeChange({ detail: { value: '0' } })
    expect(page.data.callerId).toBe('')
    expect(page.data.mode).toBe('local')
  })

  it('validates service mode and cloud environment with cloud defaults for new installations', () => {
    const app = harness(new Map([[CONFIG_KEY, {}]]))
    expect(app.config.getConfig()).toMatchObject({ mode: 'cloud', cloudEnvId: env })
    expect(() => app.config.saveConfig({ mode: 'invalid' })).toThrow(/模式/)
    expect(() => app.config.saveConfig({ mode: 'cloud', cloudEnvId: 'invalid / id' })).toThrow(/环境 ID/)
    expect(app.config.saveConfig({ mode: 'cloud', cloudEnvId: env })).toMatchObject({ mode: 'cloud', cloudEnvId: env })
  })
})


describe('chat transport receipts',()=>{
  const payload=app=>app.load('utils/chat-state').makeInput(app.load('utils/review-workflow').createSession({text:'构造测试素材',scene:'other',analysis:{ok:true,violations:[]}}),'需要核验什么？')
  const answer={kind:'chat',model:'synthetic-only',promptVersion:'chat-v1',answer:'先核事实。',proposedDraft:''}
  it('uses a separate chat action with bounded text and no file upload',async()=>{
    const app=harness(); const value=payload(app)
    app.state.handler=options=>{
      if(options.data.action==='chat'){options.success({result:{ok:true,jobId:'chat-job-1',status:'queued'}});return true}
      if(options.data.action==='status'){options.success({result:{ok:true,job:{id:'chat-job-1',status:'completed',result:answer}}});return true}
    }
    expect(await app.ai.chat(value)).toEqual(answer)
    expect(actions(app)).toEqual(['chat','status']); expect(app.state.uploads).toHaveLength(0); expect(app.state.reads).toBe(0)
    expect(app.state.calls[0].data.chat).toMatchObject({question:value.question,context:{draftText:'构造测试素材'}})
  })
  it('recovers a lost submission acknowledgement from the original receipt without resubmitting',async()=>{
    const app=harness(); const value=payload(app)
    app.state.handler=options=>{
      if(options.data.action==='chat'){options.fail({errMsg:'synthetic lost acknowledgement'});return true}
      if(options.data.action==='status'){options.success({result:{ok:true,job:{id:'chat-job-1',status:'completed',result:answer}}});return true}
    }
    await expect(app.ai.chat(value)).rejects.toBeTruthy(); expect(pending(app)).toHaveLength(1)
    expect(await app.ai.chat(value)).toEqual(answer)
    expect(actions(app)).toEqual(['chat','status']); expect(pending(app)).toHaveLength(0)
  })
})
