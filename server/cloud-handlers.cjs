'use strict'

const { engine } = require('../miniprogram/utils/engine-instance')
const { validateMedia } = require('./media.cjs')
const { runAudit } = require('./ark.cjs')
const { buildLawContext } = require('./law-context.cjs')
const { runChat } = require('./chat.cjs')
const { PROMPT_VERSION: CHAT_PROMPT_VERSION, validateInput: validateChatInput } = require('../miniprogram/utils/chat-state')
const { WORKER_PROCESSING_MS, WORKER_MODEL_TIMEOUT_MS, WORKER_DOWNLOAD_TIMEOUT_MS, WORKER_PROBE_TIMEOUT_MS } = require('./cloud-config.cjs')
const KNOWN = new Set(('IDENTITY_REQUIRED ACCESS_DENIED CLOUD_NOT_READY INVALID_REQUEST JOB_NOT_FOUND UNSUPPORTED_MEDIA INVALID_MEDIA MEDIA_TOO_LARGE MEDIA_TOO_LONG MEDIA_INSPECTION_UNAVAILABLE BUDGET_NOT_INITIALIZED BUDGET_CORRUPT STORE_CORRUPT INVALID_UPLOAD INVALID_BASELINE BUDGET_ALREADY_INITIALIZED IDEMPOTENCY_CONFLICT UPLOAD_EXPIRED UPLOAD_USED JOB_ALREADY_CLAIMED SERVICE_BUSY JOB_UNCERTAIN BUDGET_LIMIT INVALID_CLAIM INVOCATION_ALREADY_STARTED INVALID_RESULT MODEL_NOT_CONFIGURED MODEL_TIMEOUT MODEL_UNAVAILABLE MODEL_RATE_LIMIT MODEL_ACCESS_DENIED INVALID_AI_OUTPUT ADMIN_DISABLED INVALID_ADMIN_REQUEST CASE_LIMIT CASE_TOO_LARGE').split(' '))
KNOWN.add('CLOUD_WORKER_TIMEOUT')
function fail(code, message) { return Object.assign(new Error(message), { code }) }
function safeError(cause) {
  return cause && KNOWN.has(cause.code) ? { code: cause.code, message: cause.message } : { code: 'CLOUD_SERVICE_ERROR', message: '云审核服务暂未完成操作，请保留任务并人工核验，未自动重试付费请求。' }
}
function object(value) { return !!value && typeof value === 'object' && !Array.isArray(value) }
function identity(config, raw, allowUnlisted = false) {
  if (!raw || typeof raw.OPENID !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(raw.OPENID) || raw.APPID !== config.appId || raw.ENV && raw.ENV !== config.envId) throw fail('IDENTITY_REQUIRED', '无法确认当前小程序身份，请检查 AppID 和云环境关联。')
  if (!allowUnlisted && !config.allowedOpenids.has(raw.OPENID)) throw fail('ACCESS_DENIED', '当前账号尚未加入审核测试成员，请在服务设置中查看身份标识并联系管理员配置。')
  return raw.OPENID
}
function publicJob(job) {
  const value = { id: job.jobId, status: job.status, updatedAt: job.updatedAt, accountingState: job.accountingState }
  if (job.status === 'completed') value.result = job.result
  if (job.error) value.error = job.error
  return value
}

/** Trusted identity and SDK operations are injected by the cloud entry point. */
function createHandlers({ config, store, caseRepo, getIdentity, downloadFile, deleteFile, probeWorker, probeBinary, probePath, getBinaryError = () => null, audit = runAudit, chat = runChat, inspect = validateMedia, baseline, now = Date.now }) {
  async function workerHealth() {
    const raw = getIdentity()
    if (raw.OPENID) identity(config, raw)
    const binaryReady = await probeBinary()
    return { ok: true, configured: config.enabled && config.ark.configured && binaryReady, binaryReady, binaryError: binaryReady ? null : getBinaryError(), enabled: config.enabled, model: config.ark.models.text, promptVersion: config.ark.promptVersion, chatPromptVersion: CHAT_PROMPT_VERSION, workerLimits: { executionSeconds: 60, processingMs: WORKER_PROCESSING_MS, modelMs: WORKER_MODEL_TIMEOUT_MS } }
  }
  async function requireReady() {
    if (!config.enabled) throw fail('CLOUD_NOT_READY', '云端审核尚未启用，请先完成部署、预算和测试成员配置。')
    if (!config.schedulerReady) throw fail('CLOUD_NOT_READY', '云端任务调度尚未确认，请先配置处理函数的定时触发器。')
    await store.summary()
    const state = await probeWorker()
    if (!state || !state.ok || !state.configured) throw fail('CLOUD_NOT_READY', '审核处理函数尚未就绪，请检查服务端模型配置和媒体解析依赖。')
  }
  async function gateway(event) {
    try {
      if (!object(event)) throw fail('INVALID_REQUEST', '云端请求无效。')
      const owner = identity(config, getIdentity(), event.action === 'health')
      if (event.action === 'health') {
        const allowed = config.allowedOpenids.has(owner)
        let budget = null; let configured = false
        let message = allowed ? '云端尚未完成配置' : '请将下面的测试身份标识配置到云函数测试成员白名单'
        if (allowed) {
          try { await requireReady(); budget = await store.summary(); configured = true; message = '云端审核已就绪' }
          catch (cause) { message = safeError(cause).message }
        }
        return { ok: true, configured, ready: configured, allowed, callerId: owner, message, envId: config.envId, executionMode: 'cloud-jobs', models: config.ark.models, promptVersion: config.ark.promptVersion, budget, capabilities: { text: true, image: true, audio: true, video: true, maxTextLength: 3000, maxImageBytes: 8388608, maxMediaBytes: 20971520, maxDurationSeconds: 60, coverage: '云端任务处理；识别结果与覆盖范围仍需人工核验。' } }
      }
      identity(config, getIdentity())
      if (typeof event.action === 'string' && event.action.indexOf('cases.') === 0) {
        if (!caseRepo) throw fail('CLOUD_NOT_READY', '云端案例库尚未启用。')
        if (event.action === 'cases.list') return { ok: true, cases: await caseRepo.list(owner, { limit: event.limit }) }
        if (event.action === 'cases.get') return { ok: true, session: await caseRepo.get(owner, event.caseId) }
        if (event.action === 'cases.save') return { ok: true, case: await caseRepo.save(owner, event.session) }
        if (event.action === 'cases.delete') return { ok: true, deleted: await caseRepo.remove(owner, event.caseId) }
        throw fail('INVALID_REQUEST', '不支持的案例操作。')
      }
      if (event.action === 'status') {
        await store.recoverExpiredActive()
        const job = await store.getJob(owner, { jobId: event.jobId, requestId: event.requestId })
        return { ok: true, job: publicJob(job) }
      }
      await requireReady()
      if (event.action === 'chat') {
        const workerState = await probeWorker()
        if (!workerState || workerState.chatPromptVersion !== CHAT_PROMPT_VERSION) throw fail('CLOUD_NOT_READY', '处理函数尚未更新对话能力，请先更新服务端。')
        const payload = validateChatInput(event.chat)
        const job = await store.createJob(owner, { requestId: event.requestId, kind: 'chat', text: JSON.stringify(payload), scene: payload.context.scene, asset: null })
        return { ok: true, jobId: job.jobId, status: job.status }
      }
      if (event.action === 'uploadTicket') return Object.assign({ ok: true }, await store.issueUpload(owner, event.asset))
      if (event.action === 'submit') {
        const job = await store.createJob(owner, { requestId: event.requestId, text: event.text, scene: event.scene, asset: event.asset })
        return { ok: true, jobId: job.jobId, status: job.status }
      }
      throw fail('INVALID_REQUEST', '不支持的云端操作。')
    } catch (cause) { return { ok: false, error: safeError(cause) } }
  }

  async function processJob(jobId, owner, deadlineAt) {
    if (!config.enabled || !config.ark.configured) throw fail('CLOUD_NOT_READY', '云端模型尚未配置，未调用模型。')
    const claimed = await store.claimJob(jobId, owner)
    const { job, claimToken } = claimed
    let invocationAttempted = false
    let terminal = false
    const remaining = cap => {
      const value = Math.floor(deadlineAt - now())
      if (value < 1000) throw fail('CLOUD_WORKER_TIMEOUT', '云端处理时间不足，本次需要人工核验；任务已留痕，未自动重试付费请求。')
      return Math.min(cap, value)
    }
    try {
      remaining(WORKER_PROCESSING_MS)
      if (!config.allowedOpenids.has(job.owner)) throw fail('ACCESS_DENIED', '该任务提交者已不在测试成员白名单，未调用模型。')
      let asset = null
      if (job.asset) {
        // Accept only the ticket-bound file ID validated and persisted by store.
        const downloaded = await downloadFile(job.asset.fileID, job.asset.size, { timeoutMs: remaining(WORKER_DOWNLOAD_TIMEOUT_MS) })
        if (!Buffer.isBuffer(downloaded) || downloaded.length !== job.asset.size) throw fail('INVALID_MEDIA', '云端文件大小与上传凭证不一致，未调用模型。')
        asset = await inspect({ type: job.asset.type, name: job.asset.name, data: downloaded.toString('base64') }, { probePath, timeoutMs: remaining(WORKER_PROBE_TIMEOUT_MS) })
      }
      const input = job.kind === 'chat' ? validateChatInput(JSON.parse(job.text)) : { text: job.text, scene: job.scene, asset, analysis: engine.analyze(job.text, { scene: job.scene }) }
      if (job.kind !== 'chat' && input.analysis && input.analysis.violations && input.analysis.violations.length) {
        input.lawContext = buildLawContext(input.analysis.violations)
      }
      remaining(WORKER_MODEL_TIMEOUT_MS)
      // A committed marker is required before any external paid invocation.
      // If its acknowledgement is lost, keep the reservation conservatively.
      invocationAttempted = true
      await store.beginInvocation(jobId, claimToken)
      // A slow marker acknowledgement may consume the window. Recalculate it;
      // do not race a paid call or a database transaction against a timer.
      const modelConfig = Object.assign({}, config.ark, { timeoutMs: remaining(WORKER_MODEL_TIMEOUT_MS) })
      const result = await (job.kind === 'chat' ? chat : audit)(input, modelConfig)
      const finished = await store.finishJob(jobId, claimToken, { result, usage: result.usage })
      terminal = ['completed', 'failed'].includes(finished.status)
      return { ok: true, jobId, status: finished.status }
    } catch (cause) {
      const error = safeError(cause)
      try {
        const finished = await store.finishJob(jobId, claimToken, { error, noInvocation: !invocationAttempted })
        terminal = ['completed', 'failed'].includes(finished.status)
      } catch (_) { /* Unknown result/charge stays reserved; a timer recovers the stale job. */ }
      return { ok: false, error }
    } finally {
      // Files are removed only after a durable terminal state. Unknown states are
      // retained for recovery; storage lifecycle rules provide a final expiry.
      if (terminal && job.asset) { try { await deleteFile(job.asset.fileID) } catch (_) { /* Lifecycle is the fallback. Never log the file or content. */ } }
    }
  }
  async function worker(event) {
    const deadlineAt = now() + WORKER_PROCESSING_MS
    try {
      if (!object(event)) throw fail('INVALID_REQUEST', '审核处理请求无效。')
      if (event.action === 'health') return await workerHealth()
      const raw = getIdentity()
      let owner = null; let jobId
      if (raw.OPENID) {
        owner = identity(config, raw)
        const job = await store.getJob(owner, { jobId: event.jobId })
        jobId = job.jobId
      } else {
        // Only a provider timer/admin invocation can have no WeChat caller.
        // Deploy without an HTTP trigger, with authenticated function rules.
        if (event.Type !== 'Timer' || raw.ENV && raw.ENV !== config.envId) throw fail('IDENTITY_REQUIRED', '不支持匿名触发审核处理。')
        await store.recoverExpiredActive()
        const jobs = await store.findQueued(1)
        if (!jobs.length) return { ok: true, idle: true }
        jobId = jobs[0].jobId
      }
      return await processJob(jobId, owner, deadlineAt)
    } catch (cause) { return { ok: false, error: safeError(cause) } }
  }
  async function admin(event) {
    try {
      const raw = getIdentity()
      if (raw.OPENID) throw fail('ACCESS_DENIED', '初始化仅限管理员控制台，不支持小程序调用。')
      if (!object(event)) throw fail('INVALID_ADMIN_REQUEST', '管理员操作无效。')
      if (event.action === 'status') return { ok: true, budget: await store.summary() }
      if (!config.bootstrapEnabled) throw fail('ADMIN_DISABLED', '预算初始化开关未开启，未修改云端预算。')
      if (event.action !== 'initialize' || event.confirmLocalStopped !== true || !baseline || event.baselineId !== baseline.baselineId || baseline.envId !== config.envId) throw fail('INVALID_ADMIN_REQUEST', '请先停止本地付费服务，核对本次迁移基线后再初始化。')
      return { ok: true, budget: await store.initialize(baseline) }
    } catch (cause) { return { ok: false, error: safeError(cause) } }
  }
  return { gateway, worker, admin }
}
module.exports = { createHandlers, identity, safeError, publicJob }
