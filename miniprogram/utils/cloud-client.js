const { getConfig } = require('./client-config')
const { validateInput: validateChatInput } = require('./chat-state')
const { MAX_INPUT_LENGTH } = require('./rule-engine')
const PENDING_KEY = 'yanhe.cloud.pending.v1'
const GATEWAY = 'yanheGateway'
const CALL_TIMEOUT = 15000
const UPLOAD_TIMEOUT = 60000
const POLL_INTERVAL = 2000
const JOB_TIMEOUT = 210000
const LIMITS = { image: 8 * 1024 * 1024, audio: 20 * 1024 * 1024, video: 20 * 1024 * 1024 }
const STATUSES = ['queued', 'processing', 'completed', 'failed', 'uncertain']
const active = Object.create(null)
let initializedEnv = ''

function failure(code, message) { const error = new Error(message); error.code = code; return error }
function isObject(value) { return !!value && typeof value === 'object' && !Array.isArray(value) }
function validId(value) { return typeof value === 'string' && value.length > 0 && value.length <= 256 && value.trim() === value && !/[\s\u0000-\u001f]/.test(value) }

// Hash only the input identity; pending receipts never contain the review text.
function fingerprint(value) {
  const bytes = encodeURIComponent(value).replace(/%([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
  const words = []
  for (let i = 0; i < bytes.length; i++) words[i >> 2] = (words[i >> 2] || 0) | bytes.charCodeAt(i) << (24 - i % 4 * 8)
  words[bytes.length >> 2] = (words[bytes.length >> 2] || 0) | 0x80 << (24 - bytes.length % 4 * 8)
  words[((bytes.length + 8 >> 6) + 1) * 16 - 1] = bytes.length * 8
  const constants = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]
  const state = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]
  const rotate = (n, bits) => n >>> bits | n << (32 - bits)
  for (let offset = 0; offset < words.length; offset += 16) {
    const schedule = []
    let [a, b, c, d, e, f, g, h] = state
    for (let i = 0; i < 64; i++) {
      if (i < 16) schedule[i] = words[offset + i] || 0
      else {
        const x = schedule[i - 15]; const y = schedule[i - 2]
        schedule[i] = ((rotate(x, 7) ^ rotate(x, 18) ^ x >>> 3) + schedule[i - 16] + (rotate(y, 17) ^ rotate(y, 19) ^ y >>> 10) + schedule[i - 7]) | 0
      }
      const first = (h + (rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25)) + (e & f ^ ~e & g) + constants[i] + schedule[i]) | 0
      const second = ((rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22)) + (a & b ^ a & c ^ b & c)) | 0
      h = g; g = f; f = e; e = d + first | 0; d = c; c = b; b = a; a = first + second | 0
    }
    ;[a, b, c, d, e, f, g, h].forEach((part, index) => { state[index] = state[index] + part | 0 })
  }
  return state.map(part => ('00000000' + (part >>> 0).toString(16)).slice(-8)).join('')
}

function receipts() {
  try {
    const stored = wx.getStorageSync(PENDING_KEY)
    if (stored === '' || stored === undefined || stored === null) return {}
    if (!isObject(stored)) throw new Error('invalid receipt store')
    return stored
  } catch (error) { throw failure('PENDING_STORAGE_FAILED', '无法读取本机任务回执，请先恢复本机存储；本次需要人工核验。') }
}

function saveReceipt(key, receipt) {
  try {
    const stored = receipts()
    if (receipt) stored[key] = receipt
    else delete stored[key]
    wx.setStorageSync(PENDING_KEY, stored)
  } catch (error) { throw failure('PENDING_STORAGE_FAILED', '无法保存本机任务回执，本次需要人工核验；请检查本机存储，重试时会先查询原任务。') }
}

function cloudFor(env) {
  if (!wx.cloud || typeof wx.cloud.init !== 'function' || typeof wx.cloud.callFunction !== 'function') throw failure('CLOUD_UNAVAILABLE', '当前微信环境不支持云服务，请更新微信或检查云开发配置；本次需要人工核验。')
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/.test(env || '')) throw failure('INVALID_CLOUD_ENV', '云环境 ID 无效，请在服务设置中检查。')
  if (initializedEnv !== env) {
    try { wx.cloud.init({ env }); initializedEnv = env }
    catch (error) { throw failure('CLOUD_UNAVAILABLE', '云服务初始化失败，请检查小程序与云环境配置；本次需要人工核验。') }
  }
  return wx.cloud
}

function callFunction(env, name, data, timeout) {
  return new Promise((resolve, reject) => {
    let done = false
    const finish = (error, value) => { if (done) return; done = true; clearTimeout(timer); if (error) reject(error); else resolve(value) }
    const timer = setTimeout(() => finish(failure('CLOUD_CALL_TIMEOUT', '云服务响应超时，本次需要人工核验；再次审核相同内容时会先查询原任务。')), Math.min(CALL_TIMEOUT, timeout || CALL_TIMEOUT))
    try {
      cloudFor(env).callFunction({
        name, data, config: { env },
        success(response) {
          const body = response && response.result
          if (!isObject(body) || body.ok !== true) {
            const error = body && body.error
            finish(failure(error && error.code || 'CLOUD_SERVICE_ERROR', error && error.message || '云服务返回异常，本次需要人工核验。'))
          } else finish(null, body)
        },
        fail() { finish(failure('CLOUD_NETWORK_ERROR', '未能连接云审核服务，本次需要人工核验；再次审核相同内容时会先查询原任务。')) }
      })
    } catch (error) { finish(error.code ? error : failure('CLOUD_NETWORK_ERROR', '云审核服务调用失败，本次需要人工核验。')) }
  })
}

function gateway(env, action, data, timeout) { return callFunction(env, GATEWAY, Object.assign({ action }, data || {}), timeout) }

function validateInput(input) {
  if (!isObject(input) || typeof input.text !== 'string' || input.text.length > MAX_INPUT_LENGTH || ['laozihao', 'feiyi', 'other'].indexOf(input.scene) < 0) throw failure('INVALID_INPUT', '文字或场景无效，请检查输入后重新审核；本次需要人工核验。')
  const asset = input.asset
  if (!asset && !input.text.trim()) throw failure('INVALID_INPUT', '请输入文字或选择素材后再审核。')
  if (!asset) return { text: input.text, scene: input.scene, asset: null }
  if (!isObject(asset) || typeof asset.path !== 'string' || !asset.path.trim()) throw failure('MEDIA_MISSING', '原素材已失效，请重新选择后再审核；本次需要人工核验。')
  if (!LIMITS[asset.type] || !Number.isInteger(asset.size) || asset.size <= 0 || asset.size > LIMITS[asset.type]) throw failure('MEDIA_TOO_LARGE', '素材超出大小限制或无法读取文件大小，请人工核验或重新选择。')
  if (typeof asset.name !== 'string' || !asset.name.trim() || asset.name.length > 200 || /[\u0000-\u001f]/.test(asset.name)) throw failure('MEDIA_METADATA_FAILED', '素材名称无效，请重新选择文件；本次需要人工核验。')
  const duration = asset.duration === undefined || asset.duration === null ? null : asset.duration
  if (duration !== null && (typeof duration !== 'number' || !Number.isFinite(duration) || duration <= 0)) throw failure('MEDIA_METADATA_FAILED', '素材时长无效，请重新选择文件；本次需要人工核验。')
  if (asset.type !== 'image' && duration > 60) throw failure('MEDIA_TOO_LONG', '音频和视频限 60 秒内，请分段后重新选择；本次需要人工核验。')
  return { text: input.text, scene: input.scene, asset: { type: asset.type, name: asset.name, size: asset.size, duration, path: asset.path } }
}

function upload(env, asset, receipt) {
  return new Promise((resolve, reject) => {
    let done = false
    const finish = (error, value) => { if (done) return; done = true; clearTimeout(timer); if (error) reject(error); else resolve(value) }
    const timer = setTimeout(() => finish(failure('CLOUD_UPLOAD_TIMEOUT', '素材上传超时，本次需要人工核验；请确认网络后重试。')), UPLOAD_TIMEOUT)
    try {
      const cloud = cloudFor(env)
      if (typeof cloud.uploadFile !== 'function') throw failure('CLOUD_UNAVAILABLE', '当前环境无法上传素材，本次需要人工核验。')
      cloud.uploadFile({ cloudPath: receipt.cloudPath, filePath: asset.path, config: { env },
        success(value) {
          if (!value || typeof value.fileID !== 'string' || !/^cloud:\/\/\S+$/.test(value.fileID) || value.fileID.length > 1024) { finish(failure('INVALID_UPLOAD_RESULT', '素材上传未返回有效凭据，本次需要人工核验。')); return }
          finish(null, value.fileID)
        },
        fail() { finish(failure('CLOUD_UPLOAD_FAILED', '素材上传失败，本次需要人工核验；请确认文件与网络后重试。')) }
      })
    } catch (error) { finish(error.code ? error : failure('CLOUD_UPLOAD_FAILED', '素材上传失败，本次需要人工核验。')) }
  })
}

function readJob(body, receipt) {
  const job = body && body.job
  if (!isObject(job) || !validId(job.id) || STATUSES.indexOf(job.status) < 0 || receipt.jobId && receipt.jobId !== job.id) throw failure('INVALID_JOB', '云服务返回的任务状态无效，本次需要人工核验；原任务回执已保留。')
  return job
}

function finishJob(job, key, receipt) {
  if (job.status === 'completed') {
    saveReceipt(key, null)
    if (!isObject(job.result)) throw failure('INVALID_RESULT', '服务未返回有效审核结果，需要人工核验。')
    return { finished: true, result: job.result }
  }
  if (job.status === 'failed') {
    saveReceipt(key, null)
    throw failure(job.error && job.error.code || 'CLOUD_JOB_FAILED', job.error && job.error.message || '云审核任务未完成，本次需要人工核验。')
  }
  if (job.status === 'uncertain') {
    receipt.uncertain = true
    saveReceipt(key, receipt)
    throw failure('CLOUD_JOB_UNCERTAIN', '原审核任务的执行结果尚不能确定，已转人工核验；请联系管理员核对，系统不会自动重新提交。')
  }
  return { finished: false }
}

async function runReview(payload, env, key, existing) {
  cloudFor(env)
  let receipt = existing
  let job = null
  if (existing !== undefined) {
    if (!isObject(receipt) || !validId(receipt.requestId) || receipt.fingerprint !== key.slice(env.length + 1) || typeof receipt.submitStarted !== 'boolean' || typeof receipt.uncertain !== 'boolean' || typeof receipt.jobId !== 'string' || receipt.jobId && !validId(receipt.jobId)) throw failure('PENDING_STORAGE_FAILED', '原任务回执损坏，请联系管理员核对；本次不会重新提交，需要人工核验。')
    try { job = readJob(await gateway(env, 'status', receipt.jobId ? { jobId: receipt.jobId } : { requestId: receipt.requestId }), receipt) }
    catch (error) {
      if (['JOB_NOT_FOUND', 'REQUEST_NOT_FOUND'].indexOf(error.code) < 0) throw error
      if (receipt.uncertain || receipt.jobId) throw failure('CLOUD_JOB_UNCERTAIN', '原审核任务暂时无法查询，已转人工核验；请联系管理员核对，系统不会自动重新提交。')
    }
  } else {
    receipt = { requestId: 'req-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12) + '-' + Math.random().toString(36).slice(2, 12), fingerprint: key.slice(env.length + 1), ticketId: '', cloudPath: '', fileID: '', jobId: '', submitStarted: false, uncertain: false }
    saveReceipt(key, receipt)
  }
  if (job) {
    const completed = finishJob(job, key, receipt)
    if (completed.finished) return completed.result
    receipt.jobId = job.id
    saveReceipt(key, receipt)
  } else {
    if (payload.asset && !receipt.fileID) {
      const asset = { type: payload.asset.type, name: payload.asset.name, size: payload.asset.size, duration: payload.asset.duration }
      if (!receipt.ticketId) {
        const ticket = await gateway(env, 'uploadTicket', { asset })
        if (!validId(ticket.ticketId) || typeof ticket.cloudPath !== 'string' || !ticket.cloudPath.trim() || ticket.cloudPath.length > 1024) throw failure('INVALID_UPLOAD_TICKET', '服务未返回有效上传凭据，本次需要人工核验。')
        receipt.ticketId = ticket.ticketId; receipt.cloudPath = ticket.cloudPath
        saveReceipt(key, receipt)
      }
      receipt.fileID = await upload(env, payload.asset, receipt)
      saveReceipt(key, receipt)
    }
    receipt.submitStarted = true
    saveReceipt(key, receipt)
    const asset = payload.asset ? { ticketId: receipt.ticketId, fileID: receipt.fileID, type: payload.asset.type, name: payload.asset.name, size: payload.asset.size, duration: payload.asset.duration } : null
    const submitted = await gateway(env, payload.kind === 'chat' ? 'chat' : 'submit', payload.kind === 'chat' ? { chat: JSON.parse(payload.text), requestId: receipt.requestId } : { text: payload.text, scene: payload.scene, requestId: receipt.requestId, asset })
    if (!validId(submitted.jobId) || STATUSES.indexOf(submitted.status) < 0) throw failure('INVALID_JOB', '云服务未返回有效任务回执，本次需要人工核验；再次审核相同内容时会先查询原任务。')
    receipt.jobId = submitted.jobId
    saveReceipt(key, receipt)
    if (submitted.status === 'uncertain') finishJob({ id: submitted.jobId, status: 'uncertain' }, key, receipt)
  }
  // Workers are private, provider-triggered functions. Clients only submit and
  // poll their own jobs; they cannot forge timer events to process a queue.
  const deadline = Date.now() + JOB_TIMEOUT
  while (Date.now() < deadline) {
    job = readJob(await gateway(env, 'status', { jobId: receipt.jobId }, deadline - Date.now()), receipt)
    const completed = finishJob(job, key, receipt)
    if (completed.finished) return completed.result
    await new Promise(resolve => setTimeout(resolve, Math.min(POLL_INTERVAL, Math.max(0, deadline - Date.now()))))
  }
  throw failure('CLOUD_JOB_TIMEOUT', '审核任务等待超时，本次需要人工核验；原任务回执已保留，再次审核相同内容时会先查询原任务。')
}

function review(input, isChat) {
  try {
    const chat = isChat ? validateChatInput(input) : null
    const payload = chat ? { kind: 'chat', text: JSON.stringify(chat), scene: chat.context.scene, asset: null } : validateInput(input)
    const env = getConfig().cloudEnvId
    const key = env + ':' + fingerprint(JSON.stringify(payload))
    if (active[key]) return active[key]
    const existing = receipts()[key]
    const pending = runReview(payload, env, key, existing)
    active[key] = pending
    pending.then(() => { delete active[key] }, () => { delete active[key] })
    return pending
  } catch (error) { return Promise.reject(error) }
}

module.exports = { health: () => gateway(getConfig().cloudEnvId, 'health'), review: input => review(input, false), chat: input => review(input, true) }
