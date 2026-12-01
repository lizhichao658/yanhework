'use strict'

const { createHash, randomUUID } = require('node:crypto')
const { estimateUsage } = require('./budget.cjs')
const { validateInput: validateChatInput } = require('../miniprogram/utils/chat-state')
const CHAT_BUDGET_CNY = 5

const COLLECTIONS = { meta: 'yanhe_meta', jobs: 'yanhe_jobs', uploads: 'yanhe_uploads' }
const MAX_BYTES = { image: 8 * 1024 * 1024, audio: 20 * 1024 * 1024, video: 20 * 1024 * 1024 }
const EXTENSIONS = { image: ['jpg', 'jpeg', 'png', 'webp'], audio: ['mp3', 'wav', 'aac', 'm4a', 'mp4', 'mov'], video: ['mp4', 'mov'] }
const UPLOAD_TTL_MS = 60 * 60 * 1000
const CLAIM_TTL_MS = 180 * 1000
const MAX_RESULT_BYTES = 1024 * 1024
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
const HASH = /^[a-f0-9]{64}$/
const SAFE_OWNER = /^[A-Za-z0-9_-]{1,128}$/
const SAFE_REQUEST = /^[A-Za-z0-9_-]{16,80}$/
const NOTE = '云端预算保护记录，非账户账单；失败或用量不明保守保留占用，费用以方舟控制台为准。'

function fail(code, message) { return Object.assign(new Error(message), { code }) }
function object(value) { return value !== null && typeof value === 'object' && !Array.isArray(value) }
function finite(value) { return typeof value === 'number' && Number.isFinite(value) && value >= 0 }
function stamp(value) { return Number.isSafeInteger(value) && value >= 0 }
function money(value) { return Math.round(value * 1000000) / 1000000 }
function digest(value) { return createHash('sha256').update(value).digest('hex') }
// The separator prevents ambiguous concatenation of two variable-length identities.
function jobKey(owner, requestId) { return digest(`${owner}\0${requestId}`) }
function checkOwner(owner) {
  if (typeof owner !== 'string' || !SAFE_OWNER.test(owner)) throw fail('IDENTITY_REQUIRED', '无法确认当前用户身份，请重新进入小程序。')
  return owner
}
function checkRequestId(value) {
  if (typeof value !== 'string' || !(UUID.test(value) || SAFE_REQUEST.test(value))) throw fail('INVALID_REQUEST', '请求标识无效，请重新提交审核。')
  return value
}
function checkJobId(value) {
  if (typeof value !== 'string' || !HASH.test(value)) throw fail('JOB_NOT_FOUND', '未找到这份审核任务，请确认当前账号和请求标识。')
  return value
}
function mediaShape(asset) {
  if (!object(asset) || !Object.hasOwn(MAX_BYTES, asset.type)) throw fail('UNSUPPORTED_MEDIA', '仅支持图片、音频和视频素材。')
  if (typeof asset.name !== 'string' || !asset.name || asset.name.length > 180 || /[\x00-\x1f\x7f/\\]/.test(asset.name)) throw fail('INVALID_MEDIA', '素材名称无效，请重新选择本地文件。')
  if (!Number.isSafeInteger(asset.size) || asset.size <= 0) throw fail('INVALID_MEDIA', '素材大小无效，请重新选择本地文件。')
  if (asset.size > MAX_BYTES[asset.type]) throw fail('MEDIA_TOO_LARGE', asset.type === 'image' ? '图片不能超过 8 MB。' : '音视频不能超过 20 MB。')
  const extension = asset.name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1]
  if (!EXTENSIONS[asset.type].includes(extension)) throw fail('UNSUPPORTED_MEDIA', '素材扩展名不受支持，请导出为常用格式后重试。')
  const duration = asset.type === 'image' || asset.duration === undefined || asset.duration === null ? null : asset.duration
  if (duration !== null && (!finite(duration) || duration <= 0)) throw fail('INVALID_MEDIA', '素材时长无效，请重新选择。')
  if (duration !== null && duration > 60) throw fail('MEDIA_TOO_LONG', '音视频时长不能超过 60 秒，请裁剪后重试。')
  return { type: asset.type, name: asset.name, size: asset.size, duration, extension: extension === 'jpeg' ? 'jpg' : extension }
}
function publicSummary(meta) {
  return { limitCny: meta.limitCny, accountedCny: money(meta.accountedCny), remainingCny: money(Math.max(0, meta.limitCny - meta.accountedCny)), chatLimitCny: CHAT_BUDGET_CNY, chatAccountedCny: money(meta.chatAccountedCny || 0), note: NOTE }
}

/**
 * Database adapter: get(collection, id), find(collection, equalityQuery, limit),
 * transaction(async tx => ...), where tx has get and set. Transactions must be
 * serializable across processes and commit only when their callback resolves.
 * find must order jobs by createdAt ascending before applying its limit.
 * All collections are server-only: callers must use a trusted server identity.
 */
function createCloudStore({ db, envId, budgetLimit = 30, now = Date.now, uuid = randomUUID } = {}) {
  if (!db || !['get', 'find', 'transaction'].every(method => typeof db[method] === 'function')) throw fail('STORE_CONFIG', '云端数据库尚未正确配置。')
  if (typeof envId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(envId)) throw fail('STORE_CONFIG', '云环境标识无效。')
  if (!finite(budgetLimit) || budgetLimit > 30) throw fail('BUDGET_CONFIG', '云端预算上限必须在 0 至 30 元以内。')
  if (typeof now !== 'function' || typeof uuid !== 'function') throw fail('STORE_CONFIG', '云端任务时钟或标识生成器无效。')

  function time() {
    const value = now()
    if (!stamp(value)) throw fail('STORE_CONFIG', '云端任务时钟异常，请稍后重试。')
    return value
  }
  function uniqueId() {
    const value = uuid()
    if (typeof value !== 'string' || !UUID.test(value)) throw fail('STORE_CONFIG', '云端任务标识生成失败，请稍后重试。')
    return value
  }
  function checkMeta(meta) {
    if (!meta) throw fail('BUDGET_NOT_INITIALIZED', '云端预算尚未初始化，请管理员核对历史用量后启用。')
    if (!object(meta) || meta.schemaVersion !== 1 || meta.envId !== envId || !finite(meta.limitCny) || meta.limitCny > budgetLimit || meta.limitCny > 30 ||
      !finite(meta.accountedCny) || !finite(meta.baselineCny) || meta.baselineCny > meta.limitCny || meta.accountedCny + 1e-9 < meta.baselineCny ||
      !stamp(meta.createdAt) || !stamp(meta.updatedAt) || !Number.isSafeInteger(meta.revision) || meta.revision < 0 ||
      !((meta.activeJobId === null && meta.activeStartedAt === null) || (typeof meta.activeJobId === 'string' && HASH.test(meta.activeJobId) && stamp(meta.activeStartedAt)))) {
      throw fail('BUDGET_CORRUPT', '云端预算记录异常，请核对账单后修复；未自动重置额度。')
    }
    if (meta.chatAccountedCny !== undefined && (!finite(meta.chatAccountedCny) || meta.chatAccountedCny > meta.accountedCny + 1e-9)) throw fail('BUDGET_CORRUPT', '对话预算记录异常，未自动重置。')
    return meta
  }
  function checkJob(job) {
    if (job && job.kind !== undefined && !['audit', 'chat'].includes(job.kind)) throw fail('STORE_CORRUPT', '任务类型异常。')
    if (!object(job) || job.schemaVersion !== 1 || typeof job.jobId !== 'string' || !HASH.test(job.jobId) || typeof job.owner !== 'string' || !SAFE_OWNER.test(job.owner) ||
      typeof job.requestId !== 'string' || !(UUID.test(job.requestId) || SAFE_REQUEST.test(job.requestId)) || job.jobId !== jobKey(job.owner, job.requestId) ||
      typeof job.payloadHash !== 'string' || !HASH.test(job.payloadHash) || !['queued', 'processing', 'completed', 'failed', 'uncertain'].includes(job.status) ||
      !finite(job.accountedCny) || !finite(job.reservedCny) || !stamp(job.createdAt) || !stamp(job.updatedAt)) throw fail('STORE_CORRUPT', '云端审核任务记录异常，请联系管理员核验。')
    const unclaimed = job.status === 'queued' || job.kind === 'chat' && job.status === 'failed' && job.accountingState === 'rejected_before_invocation' && job.invocationStartedAt === null && job.error && job.error.code === 'BUDGET_LIMIT'
    if (unclaimed ? job.claimToken !== null || job.reservationId !== null || job.reservedCny !== 0 || job.accountedCny !== 0
      : typeof job.claimToken !== 'string' || !UUID.test(job.claimToken) || job.reservationId !== job.jobId || !stamp(job.startedAt) || ![0.1, 13].includes(job.reservedCny)) {
      throw fail('STORE_CORRUPT', '云端审核任务占用记录异常，请联系管理员核验。')
    }
    return job
  }
  function checkFileID(fileID, cloudPath) {
    if (typeof fileID !== 'string' || fileID.length > 800 || /[%\\\x00-\x20\x7f]/.test(fileID)) throw fail('INVALID_UPLOAD', '素材引用无效，请重新上传本人的素材。')
    const parts = /^cloud:\/\/([^/]+)\/(.+)$/.exec(fileID)
    const prefix = `${envId}.`
    if (!parts || !parts[1].startsWith(prefix) || !/^[A-Za-z0-9_-]{1,200}$/.test(parts[1].slice(prefix.length)) || parts[2] !== cloudPath || parts[2].split('/').some(part => part === '.' || part === '..')) {
      throw fail('INVALID_UPLOAD', '素材不属于当前云环境或上传凭证，请重新上传本人的素材。')
    }
  }
  function checkTicket(ticket, ticketId) {
    if (!object(ticket) || ticket.schemaVersion !== 1 || ticket.ticketId !== ticketId || !UUID.test(ticket.ticketId) || !SAFE_OWNER.test(ticket.owner || '') ||
      !stamp(ticket.createdAt) || !stamp(ticket.expiresAt) || ticket.expiresAt !== ticket.createdAt + UPLOAD_TTL_MS ||
      !['issued', 'consumed'].includes(ticket.status) || !(ticket.jobId === null || typeof ticket.jobId === 'string' && HASH.test(ticket.jobId))) throw fail('INVALID_UPLOAD', '上传凭证无效，请重新选择并上传素材。')
    const shape = mediaShape(ticket)
    if (ticket.cloudPath !== `yanhe-media/${ticket.owner}/${ticketId}.${shape.extension}` || ticket.status === 'issued' && ticket.jobId !== null || ticket.status === 'consumed' && ticket.jobId === null) throw fail('INVALID_UPLOAD', '上传凭证内容异常，请重新上传素材。')
    return ticket
  }

  async function initialize(baseline) {
    if (!object(baseline) || !finite(baseline.limitCny) || baseline.limitCny > budgetLimit || baseline.limitCny > 30 || !finite(baseline.accountedCny) || baseline.accountedCny > baseline.limitCny) throw fail('INVALID_BASELINE', '请提供 30 元以内的预算及已核对的历史占用总额，历史占用不能小于零或超过上限。')
    const at = time()
    return db.transaction(async tx => {
      if (await tx.get(COLLECTIONS.meta, 'budget')) throw fail('BUDGET_ALREADY_INITIALIZED', '云端预算已存在，不能覆盖或重新清零；请先人工核对账单。')
      const meta = { schemaVersion: 1, envId, limitCny: baseline.limitCny, accountedCny: baseline.accountedCny, baselineCny: baseline.accountedCny, activeJobId: null, activeStartedAt: null, revision: 0, createdAt: at, updatedAt: at }
      await tx.set(COLLECTIONS.meta, 'budget', meta)
      return publicSummary(meta)
    })
  }

  async function summary() { return publicSummary(checkMeta(await db.get(COLLECTIONS.meta, 'budget'))) }

  async function issueUpload(owner, asset) {
    checkOwner(owner)
    const shape = mediaShape(asset)
    const ticketId = uniqueId()
    const at = time()
    const cloudPath = `yanhe-media/${owner}/${ticketId}.${shape.extension}`
    await db.transaction(async tx => {
      checkMeta(await tx.get(COLLECTIONS.meta, 'budget'))
      if (await tx.get(COLLECTIONS.uploads, ticketId)) throw fail('ID_CONFLICT', '上传凭证标识冲突，请重新选择素材。')
      await tx.set(COLLECTIONS.uploads, ticketId, { schemaVersion: 1, ticketId, owner, type: shape.type, name: shape.name, size: shape.size, duration: shape.duration, cloudPath, status: 'issued', jobId: null, consumedAt: null, createdAt: at, expiresAt: at + UPLOAD_TTL_MS })
    })
    return { ticketId, cloudPath, expiresAt: at + UPLOAD_TTL_MS }
  }

  async function createJob(owner, input) {
    checkOwner(owner)
    if (!object(input)) throw fail('INVALID_REQUEST', '审核请求无效。')
    const requestId = checkRequestId(input.requestId)
    const kind = input.kind === undefined ? 'audit' : input.kind
    if (!['audit', 'chat'].includes(kind)) throw fail('INVALID_REQUEST', '任务类型无效。')
    let text = input.text === undefined ? '' : input.text
    const scene = input.scene || 'other'
    if (typeof text !== 'string' || text.length > (kind === 'chat' ? 12000 : 3000)) throw fail('INVALID_REQUEST', '审核文字或对话内容超过限制。')
    if (kind === 'chat') {
      if (input.asset) throw fail('INVALID_REQUEST', '对话只接收文字上下文，不重复上传媒体。')
      let parsed
      try { parsed = JSON.parse(text) } catch (_) { throw fail('INVALID_REQUEST', '对话内容无效。') }
      const normalized = validateChatInput(parsed)
      if (normalized.context.scene !== scene) throw fail('INVALID_REQUEST', '对话场景不一致。')
      text = JSON.stringify(normalized)
    }
    if (!['laozihao', 'feiyi', 'other'].includes(scene)) throw fail('INVALID_REQUEST', '适用场景无效。')
    let asset = null
    if (input.asset !== null && input.asset !== undefined) {
      const shape = mediaShape(input.asset)
      if (typeof input.asset.ticketId !== 'string' || !UUID.test(input.asset.ticketId) || typeof input.asset.fileID !== 'string') throw fail('INVALID_UPLOAD', '素材上传凭证无效，请重新上传。')
      asset = { ticketId: input.asset.ticketId, fileID: input.asset.fileID, type: shape.type, name: shape.name, size: shape.size, duration: shape.duration }
    }
    if (!text.trim() && !asset) throw fail('INVALID_REQUEST', '请输入文字或选择一份素材。')
    const payloadHash = digest(JSON.stringify(kind === 'chat' ? { kind, text, scene, asset } : { text, scene, asset }))
    const jobId = jobKey(owner, requestId)
    const at = time()
    return db.transaction(async tx => {
      const meta = checkMeta(await tx.get(COLLECTIONS.meta, 'budget'))
      const existing = await tx.get(COLLECTIONS.jobs, jobId)
      if (existing) {
        checkJob(existing)
        if (existing.owner !== owner || existing.payloadHash !== payloadHash) throw fail('IDEMPOTENCY_CONFLICT', '同一请求标识对应的内容已改变，请使用新的请求标识。')
        return existing
      }
      if (kind === 'chat' && ((meta.chatAccountedCny || 0) + 0.1 > CHAT_BUDGET_CNY + 1e-9 || meta.accountedCny + 0.1 > meta.limitCny + 1e-9)) throw fail('BUDGET_LIMIT', '对话或总测试预算保护已触发，请核对用量。')
      let ticket
      if (asset) {
        ticket = checkTicket(await tx.get(COLLECTIONS.uploads, asset.ticketId), asset.ticketId)
        if (ticket.owner !== owner) throw fail('INVALID_UPLOAD', '素材上传凭证不属于当前用户，请重新上传本人的素材。')
        if (ticket.expiresAt <= at) throw fail('UPLOAD_EXPIRED', '素材上传凭证已过期，请重新上传。')
        if (ticket.status !== 'issued' || ticket.jobId !== null) throw fail('UPLOAD_USED', '这份上传凭证已用于其他审核，请重新上传素材。')
        if (['type', 'name', 'size', 'duration'].some(key => ticket[key] !== asset[key])) throw fail('INVALID_UPLOAD', '素材信息与上传凭证不一致，请重新上传。')
        checkFileID(asset.fileID, ticket.cloudPath)
        asset = { ...asset, cloudPath: ticket.cloudPath }
      }
      const job = { schemaVersion: 1, jobId, owner, requestId, payloadHash, status: 'queued', text, scene, asset, claimToken: null, reservationId: null, reservedCny: 0, accountedCny: 0, accountingState: 'none', result: null, error: null, usage: null, createdAt: at, updatedAt: at, startedAt: null, invocationStartedAt: null, completedAt: null }
      if (kind === 'chat') job.kind = kind
      if (ticket) await tx.set(COLLECTIONS.uploads, ticket.ticketId, { ...ticket, status: 'consumed', jobId, consumedAt: at })
      await tx.set(COLLECTIONS.jobs, jobId, job)
      return job
    })
  }

  async function getJob(owner, lookup) {
    checkOwner(owner)
    if (!object(lookup)) throw fail('JOB_NOT_FOUND', '未找到这份审核任务，请确认当前账号和请求标识。')
    const jobId = lookup.jobId === undefined ? jobKey(owner, checkRequestId(lookup.requestId)) : checkJobId(lookup.jobId)
    const job = await db.get(COLLECTIONS.jobs, jobId)
    if (!job || job.owner !== owner) throw fail('JOB_NOT_FOUND', '未找到这份审核任务，请确认当前账号和请求标识。')
    return checkJob(job)
  }

  async function claimJob(jobId, ownerOrNull) {
    checkJobId(jobId)
    if (ownerOrNull !== null) checkOwner(ownerOrNull)
    const at = time()
    const claimToken = uniqueId()
    const outcome = await db.transaction(async tx => {
      let meta = checkMeta(await tx.get(COLLECTIONS.meta, 'budget'))
      const rawJob = await tx.get(COLLECTIONS.jobs, jobId)
      if (!rawJob || ownerOrNull !== null && rawJob.owner !== ownerOrNull) throw fail('JOB_NOT_FOUND', '未找到这份审核任务，请确认当前账号和请求标识。')
      let job = checkJob(rawJob)
      let staleJob = null
      if (meta.activeJobId !== null) {
        const active = meta.activeJobId === jobId ? job : checkJob(await tx.get(COLLECTIONS.jobs, meta.activeJobId))
        if (active.status !== 'processing' || active.startedAt !== meta.activeStartedAt || meta.accountedCny + 1e-9 < active.accountedCny) throw fail('BUDGET_CORRUPT', '云端在途任务与预算记录不一致，请管理员核验。')
        if (at - meta.activeStartedAt < CLAIM_TTL_MS) {
          throw fail(meta.activeJobId === jobId ? 'JOB_ALREADY_CLAIMED' : 'SERVICE_BUSY', meta.activeJobId === jobId ? '这份审核任务已开始处理，请查询原任务进度。' : '另一份素材正在处理，请稍后查询或人工核验。')
        }
        staleJob = { ...active, status: 'uncertain', completedAt: at, updatedAt: at, error: { code: 'JOB_UNCERTAIN', message: '任务处理超时，费用可能已产生；已保留预算占用，请人工核验，不能自动重试。' } }
        meta = { ...meta, activeJobId: null, activeStartedAt: null, updatedAt: at, revision: meta.revision + 1 }
        if (active.jobId === jobId) job = staleJob
      }
      const rejection = job.status !== 'queued'
        ? fail(job.status === 'uncertain' ? 'JOB_UNCERTAIN' : 'JOB_ALREADY_CLAIMED', '这份任务已处理或处理状态不明，请查询原任务，不能重复调用付费审核。')
        : job.kind === 'chat' && (meta.chatAccountedCny || 0) + 0.1 > CHAT_BUDGET_CNY + 1e-9
          ? fail('BUDGET_LIMIT', '问问言合的5元测试预算保护已触发，请核对用量。')
        : meta.accountedCny + (job.asset ? 13 : 0.1) > meta.limitCny + 1e-9
          ? fail('BUDGET_LIMIT', '开发测试预算保护已触发，请核对用量或改为人工核验。') : null
      // Returning an error envelope commits stale recovery even when the new claim
      // is rejected. Throwing inside the transaction would undo that recovery.
      if (staleJob) {
        await tx.set(COLLECTIONS.jobs, staleJob.jobId, staleJob)
        await tx.set(COLLECTIONS.meta, 'budget', meta)
      }
      if (rejection) {
        if (job.kind === 'chat' && job.status === 'queued' && rejection.code === 'BUDGET_LIMIT') await tx.set(COLLECTIONS.jobs, jobId, { ...job, status: 'failed', accountingState: 'rejected_before_invocation', updatedAt: at, completedAt: at, error: { code: rejection.code, message: rejection.message } })
        return { error: { code: rejection.code, message: rejection.message } }
      }
      const amount = job.asset ? 13 : 0.1
      job = { ...job, status: 'processing', claimToken, reservationId: jobId, reservedCny: amount, accountedCny: amount, accountingState: 'reserved', startedAt: at, updatedAt: at }
      meta = { ...meta, accountedCny: money(meta.accountedCny + amount), activeJobId: jobId, activeStartedAt: at, updatedAt: at, revision: meta.revision + 1 }
      if (job.kind === 'chat') meta.chatAccountedCny = money((meta.chatAccountedCny || 0) + amount)
      await tx.set(COLLECTIONS.jobs, jobId, job)
      await tx.set(COLLECTIONS.meta, 'budget', meta)
      return { job, reservationId: jobId, claimToken }
    })
    if (outcome.error) throw fail(outcome.error.code, outcome.error.message)
    return outcome
  }

  async function findQueued(limit = 1) {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw fail('INVALID_REQUEST', '任务读取数量必须在 1 至 100 之间。')
    checkMeta(await db.get(COLLECTIONS.meta, 'budget'))
    const jobs = await db.find(COLLECTIONS.jobs, { status: 'queued' }, limit)
    if (!Array.isArray(jobs) || jobs.some(job => checkJob(job).status !== 'queued')) throw fail('STORE_CORRUPT', '云端审核队列记录异常，请联系管理员核验。')
    return jobs.sort((left, right) => left.createdAt - right.createdAt || left.jobId.localeCompare(right.jobId)).slice(0, limit)
  }

  async function recoverExpiredActive() {
    const at = time()
    return db.transaction(async tx => {
      const meta = checkMeta(await tx.get(COLLECTIONS.meta, 'budget'))
      if (!meta.activeJobId || at - meta.activeStartedAt < CLAIM_TTL_MS) return null
      const job = checkJob(await tx.get(COLLECTIONS.jobs, meta.activeJobId))
      if (job.status !== 'processing' || job.startedAt !== meta.activeStartedAt) throw fail('BUDGET_CORRUPT', '云端在途任务与预算不一致，请管理员核验。')
      const expired = { ...job, status: 'uncertain', completedAt: at, updatedAt: at, error: { code: 'JOB_UNCERTAIN', message: '任务超时，费用可能已产生；保留占用，请人工核验，不会自动重复付费调用。' } }
      await tx.set(COLLECTIONS.jobs, job.jobId, expired)
      await tx.set(COLLECTIONS.meta, 'budget', { ...meta, activeJobId: null, activeStartedAt: null, updatedAt: at, revision: meta.revision + 1 })
      return expired
    })
  }

  async function beginInvocation(jobId, claimToken) {
    checkJobId(jobId)
    if (typeof claimToken !== 'string' || !UUID.test(claimToken)) throw fail('INVALID_CLAIM', '任务处理凭证无效，未开始付费审核。')
    const at = time()
    const outcome = await db.transaction(async tx => {
      const meta = checkMeta(await tx.get(COLLECTIONS.meta, 'budget'))
      const rawJob = await tx.get(COLLECTIONS.jobs, jobId)
      if (!rawJob) throw fail('JOB_NOT_FOUND', '未找到这份审核任务，请确认当前账号和请求标识。')
      const job = checkJob(rawJob)
      if (job.claimToken !== claimToken) throw fail('INVALID_CLAIM', '任务处理凭证不匹配，未开始付费审核。')
      if (job.status !== 'processing') throw fail(job.status === 'uncertain' ? 'JOB_UNCERTAIN' : 'INVALID_CLAIM', '任务已结束或状态不明，不能重复开始付费审核。')
      if (job.invocationStartedAt !== null && job.invocationStartedAt !== undefined) throw fail('INVOCATION_ALREADY_STARTED', '这份任务已进入付费审核阶段，不能重复调用。')
      if (meta.activeJobId !== jobId || meta.activeStartedAt !== job.startedAt || meta.accountedCny + 1e-9 < job.accountedCny) throw fail('BUDGET_CORRUPT', '云端在途任务与预算记录不一致，请管理员核验。')
      if (at - job.startedAt >= CLAIM_TTL_MS) {
        await tx.set(COLLECTIONS.jobs, jobId, { ...job, status: 'uncertain', updatedAt: at, completedAt: at, error: { code: 'JOB_UNCERTAIN', message: '任务处理资格已超时，保留预算占用，请人工核验。' } })
        await tx.set(COLLECTIONS.meta, 'budget', { ...meta, activeJobId: null, activeStartedAt: null, updatedAt: at, revision: meta.revision + 1 })
        return { error: { code: 'JOB_UNCERTAIN', message: '任务处理资格已超时，未开始新的付费审核，请人工核验。' } }
      }
      const started = { ...job, invocationStartedAt: at, updatedAt: at }
      await tx.set(COLLECTIONS.jobs, jobId, started)
      return { job: started }
    })
    if (outcome.error) throw fail(outcome.error.code, outcome.error.message)
    return outcome.job
  }

  async function finishJob(jobId, claimToken, completion = {}) {
    checkJobId(jobId)
    if (typeof claimToken !== 'string' || !UUID.test(claimToken)) throw fail('INVALID_CLAIM', '任务处理凭证无效，未更改审核结果或预算。')
    if (!object(completion)) throw fail('INVALID_RESULT', '审核结果格式无效，请人工核验。')
    const hasResult = completion.result !== undefined && completion.result !== null
    if (hasResult && completion.error) throw fail('INVALID_RESULT', '审核结果与错误状态冲突，请人工核验。')
    if (completion.noInvocation !== undefined && typeof completion.noInvocation !== 'boolean' || completion.noInvocation && (hasResult || !completion.error)) throw fail('INVALID_RESULT', '仅已确认调用前失败的任务可以申请释放预算。')
    let result = null
    if (hasResult) {
      try {
        if (!object(completion.result)) throw new Error('result must be an object')
        const encoded = JSON.stringify(completion.result)
        if (Buffer.byteLength(encoded, 'utf8') > MAX_RESULT_BYTES) throw new Error('result too large')
        result = JSON.parse(encoded)
      } catch { throw fail('INVALID_RESULT', '审核结果无效或超过 1 MB，请人工核验。') }
    }
    const estimated = hasResult ? estimateUsage(completion.usage) : null
    const knownCost = estimated !== null && finite(estimated)
    const cost = knownCost ? Math.max(money(estimated), 0.000001) : null
    const suppliedError = completion.error
    const error = hasResult ? null : {
      code: object(suppliedError) && typeof suppliedError.code === 'string' && /^[A-Z0-9_]{1,80}$/.test(suppliedError.code) ? suppliedError.code : 'MODEL_RESULT_UNKNOWN',
      message: object(suppliedError) && typeof suppliedError.message === 'string' && suppliedError.message.length > 0 && suppliedError.message.length <= 500 ? suppliedError.message : '审核未能完成，费用可能已产生；已保留预算占用，请人工核验。'
    }
    const at = time()
    return db.transaction(async tx => {
      const meta = checkMeta(await tx.get(COLLECTIONS.meta, 'budget'))
      const rawJob = await tx.get(COLLECTIONS.jobs, jobId)
      if (!rawJob) throw fail('JOB_NOT_FOUND', '未找到这份审核任务，请确认当前账号和请求标识。')
      const job = checkJob(rawJob)
      if (job.claimToken !== claimToken) throw fail('INVALID_CLAIM', '任务处理凭证不匹配，未更改审核结果或预算。')
      if (job.status === 'uncertain') throw fail('JOB_UNCERTAIN', '任务已超时转为人工核验，迟到结果未改变预算，不能自动重试。')
      // Repeated asynchronous delivery returns the first committed outcome.
      if (['completed', 'failed'].includes(job.status)) return job
      if (job.status !== 'processing') throw fail('INVALID_CLAIM', '任务尚未取得处理资格，未更改审核结果或预算。')
      if (meta.activeJobId !== jobId || meta.activeStartedAt !== job.startedAt || meta.accountedCny + 1e-9 < job.accountedCny) throw fail('BUDGET_CORRUPT', '云端在途任务与预算记录不一致，请管理员核验。')
      if (completion.noInvocation && job.invocationStartedAt !== null && job.invocationStartedAt !== undefined) throw fail('INVOCATION_ALREADY_STARTED', '任务已进入付费审核阶段，不能释放未知费用的预算占用。')
      const amount = completion.noInvocation ? 0 : knownCost ? cost : job.accountedCny
      const accountedCny = money(meta.accountedCny - job.accountedCny + amount)
      if (!finite(accountedCny)) throw fail('BUDGET_CORRUPT', '云端预算结算数值异常，已保留原占用，请管理员核验。')
      const finished = { ...job, status: hasResult ? 'completed' : completion.error ? 'failed' : 'uncertain', result, error, usage: knownCost ? { promptTokens: completion.usage.promptTokens, completionTokens: completion.usage.completionTokens, audioTokens: completion.usage.audioTokens } : null, accountedCny: amount, accountingState: completion.noInvocation ? 'released_before_invocation' : knownCost ? 'estimated' : 'reserved', updatedAt: at, completedAt: at }
      await tx.set(COLLECTIONS.jobs, jobId, finished)
      const nextMeta = { ...meta, accountedCny, activeJobId: null, activeStartedAt: null, updatedAt: at, revision: meta.revision + 1 }
      if (job.kind === 'chat') nextMeta.chatAccountedCny = money((meta.chatAccountedCny || 0) - job.accountedCny + amount)
      await tx.set(COLLECTIONS.meta, 'budget', nextMeta)
      return finished
    })
  }

  // Advisory only: never delete files here, and never return consumed uploads.
  async function cleanupExpired(limit = 100) {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw fail('INVALID_REQUEST', '清理读取数量必须在 1 至 100 之间。')
    checkMeta(await db.get(COLLECTIONS.meta, 'budget'))
    const at = time()
    const tickets = await db.find(COLLECTIONS.uploads, { status: 'issued' }, limit)
    if (!Array.isArray(tickets)) throw fail('STORE_CORRUPT', '云端上传凭证记录异常，请管理员核验。')
    return tickets.map(ticket => checkTicket(ticket, ticket.ticketId)).filter(ticket => ticket.jobId === null && ticket.expiresAt <= at)
  }

  return { initialize, summary, issueUpload, createJob, getJob, claimJob, findQueued, beginInvocation, finishJob, cleanupExpired, recoverExpiredActive }
}

module.exports = { createCloudStore, COLLECTIONS, UPLOAD_TTL_MS, CLAIM_TTL_MS, MAX_RESULT_BYTES }
