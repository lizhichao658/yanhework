const http = require('node:http')
const fs = require('node:fs')
const crypto = require('node:crypto')
const path = require('node:path')
const { loadLocalEnv, readConfig } = require('./config.cjs')
const { runAudit } = require('./ark.cjs')
const { runChat } = require('./chat.cjs')
const { validateInput: validateChatInput } = require('../miniprogram/utils/chat-state')
const { validateMedia } = require('./media.cjs')
const { BudgetLedger, estimateUsage } = require('./budget.cjs')
const { engine } = require('../miniprogram/utils/engine-instance.js')
const { buildLawContext } = require('./law-context.cjs')
const USER_ERROR_CODES = new Set(['INVALID_REQUEST', 'UNSUPPORTED_MEDIA', 'INVALID_MEDIA', 'MEDIA_TOO_LARGE', 'MEDIA_TOO_LONG', 'MEDIA_INSPECTION_UNAVAILABLE', 'PAYLOAD_TOO_LARGE', 'BUDGET_LIMIT', 'MODEL_NOT_CONFIGURED', 'AGENT_PLAN_KEY_NOT_SUPPORTED', 'MODEL_TIMEOUT', 'MODEL_UNAVAILABLE', 'MODEL_RATE_LIMIT', 'MODEL_ACCESS_DENIED', 'INVALID_AI_OUTPUT'])

const WEB_FILES = { '/': 'index.html', '/index.html': 'index.html', '/app.js': 'app.js', '/style.css': 'style.css' }
const CONTENT_TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.ico': 'image/x-icon' }

function safeEqual(a, b) {
  const left = Buffer.from(a || '')
  const right = Buffer.from(b || '')
  return left.length === right.length && crypto.timingSafeEqual(left, right)
}

function reply(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
  res.end(JSON.stringify(body))
}

function readJSON(req) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > 30 * 1024 * 1024) { reject(Object.assign(new Error('请求文件过大，请压缩或拆分后重新检查。'), { code: 'PAYLOAD_TOO_LARGE' })); req.resume(); return }
      chunks.push(chunk)
    })
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))) } catch (_) { reject(Object.assign(new Error('请求不是有效的 JSON 数据。'), { code: 'INVALID_REQUEST' })) } })
    req.on('error', () => reject(Object.assign(new Error('请求传输中断。'), { code: 'INVALID_REQUEST' })))
    req.on('aborted', () => reject(Object.assign(new Error('请求传输中断。'), { code: 'INVALID_REQUEST' })))
  })
}

function validateInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw Object.assign(new Error('审核请求无效。'), { code: 'INVALID_REQUEST' })
  const text = body.text === undefined ? '' : body.text
  if (typeof text !== 'string' || text.length > 3000) throw Object.assign(new Error('文字需为不超过 3000 字的文本。'), { code: 'INVALID_REQUEST' })
  if (!text.trim() && !body.asset) throw Object.assign(new Error('请输入文字或选择一份素材。'), { code: 'INVALID_REQUEST' })
  const scene = body.scene || 'other'
  if (!['laozihao', 'feiyi', 'other'].includes(scene)) throw Object.assign(new Error('适用场景无效。'), { code: 'INVALID_REQUEST' })
  if (body.asset && !['image', 'audio', 'video'].includes(body.asset.type)) throw Object.assign(new Error('素材类型尚未支持。'), { code: 'UNSUPPORTED_MEDIA' })
  const analysis = engine.analyze(text, { scene })
  return { text, scene, asset: body.asset || null, analysis, lawContext: buildLawContext(analysis.violations) }
}

function dayKey() { return new Date().toISOString().slice(0, 10) }

function serveWeb(req, res, pathname, webDir) {
  const name = WEB_FILES[pathname]
  if (!name) return false
  const file = path.join(webDir, name)
  if (!fs.existsSync(file)) return false
  const body = fs.readFileSync(file)
  res.writeHead(200, {
    'Content-Type': CONTENT_TYPES[path.extname(name)] || 'application/octet-stream',
    'Content-Length': body.length,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'"
  })
  res.end(req.method === 'HEAD' ? undefined : body)
  return true
}

function createService(options = {}) {
  const config = options.config || readConfig(loadLocalEnv())
  const ledger = options.ledger || new BudgetLedger(path.join(config.runtimeDir, 'budget.jsonl'), config.budget)
  const audit = options.audit || runAudit
  const chat = options.chat || runChat
  const inspect = options.validateMedia || validateMedia
  const demo = Object.assign({ enabled: false, dailyBudgetCny: 3, perIp: 3, origin: '' }, options.demo || {
    enabled: config.demoEnabled, dailyBudgetCny: config.demoBudgetCny, perIp: config.demoPerIp, origin: config.demoOrigin
  })
  const demoState = { day: dayKey(), spentCny: 0, ips: new Map() }
  function resetDemo() {
    if (demoState.day === dayKey()) return
    demoState.day = dayKey(); demoState.spentCny = 0; demoState.ips.clear()
  }
  function clientIp(req) {
    const forwarded = req.headers['x-forwarded-for']
    if (config.trustProxy && typeof forwarded === 'string' && forwarded) return forwarded.split(',')[0].trim()
    return req.socket.remoteAddress || 'unknown'
  }
  let active = false
  const server = http.createServer(async (req, res) => {
    let url
    try { url = new URL(req.url, 'http://localhost') }
    catch (_) { return reply(res, 400, { ok: false, error: { code: 'INVALID_REQUEST', message: '请求地址无效。' } }) }
    const origin = req.headers.origin
    if (origin) {
      const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
      let sameHost = false
      try { sameHost = new URL(origin).host === req.headers.host } catch (_) { sameHost = false }
      const allowed = local || sameHost || (demo.origin && origin === demo.origin)
      if (!allowed) return reply(res, 403, { ok: false, error: { code: 'ORIGIN_DENIED', message: '该来源不能访问审核服务。' } })
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Vary', 'Origin')
      res.setHeader('Access-Control-Allow-Headers', 'content-type,x-yanhe-token')
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
    }
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end() }
    if ((req.method === 'GET' || req.method === 'HEAD') && serveWeb(req, res, url.pathname, config.webDir)) return
    const demoPath = url.pathname === '/api/demo/health' || url.pathname === '/api/demo/review'
    if (!demoPath && config.accessToken && !safeEqual(req.headers['x-yanhe-token'], config.accessToken)) return reply(res, 401, { ok: false, error: { code: 'ACCESS_DENIED', message: '服务访问口令不正确。' } })
    if (req.method === 'GET' && url.pathname === '/api/health') {
      return reply(res, 200, { ok: true, configured: config.configured, models: config.models, keyType: config.keyType === 'payg' ? 'ordinary_payg' : 'not_configured', promptVersion: config.promptVersion, capabilities: { text: true, image: true, audio: true, video: true, maxTextLength: 3000, maxImageBytes: 8388608, maxMediaBytes: 20971520, maxDurationSeconds: 60, coverage: '模型辅助检查，媒体仍需人工对照原件。' }, budget: ledger.summary() })
    }
    if (req.method === 'GET' && url.pathname === '/api/demo/health') {
      resetDemo()
      return reply(res, 200, { ok: true, enabled: demo.enabled, configured: config.configured, remainingCny: Number(Math.max(0, demo.dailyBudgetCny - demoState.spentCny).toFixed(6)), dailyBudgetCny: demo.dailyBudgetCny, perIp: demo.perIp, model: config.models.text, promptVersion: config.promptVersion })
    }
    if (req.method !== 'POST' || !['/api/review', '/api/chat', '/api/demo/review'].includes(url.pathname)) return reply(res, 404, { ok: false, error: { code: 'NOT_FOUND', message: '接口不存在。' } })
    if (url.pathname === '/api/demo/review' && !demo.enabled) return reply(res, 404, { ok: false, error: { code: 'NOT_FOUND', message: '公开演示未开启。' } })
    if (active) return reply(res, 429, { ok: false, error: { code: 'SERVICE_BUSY', message: '另一份素材正在处理，请稍后重试或人工核验。' } })
    active = true
    try {
      if (url.pathname === '/api/demo/review') {
        resetDemo()
        const ip = clientIp(req)
        const used = demoState.ips.get(ip) || 0
        if (used >= demo.perIp) return reply(res, 429, { ok: false, error: { code: 'DEMO_RATE_LIMIT', message: '今天的公开演示次数已用完，请明天再试或运行本地版。' } })
        const body = await readJSON(req)
        if (body && body.asset) return reply(res, 400, { ok: false, error: { code: 'UNSUPPORTED_MEDIA', message: '公开文字演示暂不支持图片、音频和视频。' } })
        const input = validateInput(Object.assign({}, body, { asset: null }))
        if (input.text.length > 1500) return reply(res, 400, { ok: false, error: { code: 'INVALID_REQUEST', message: '公开演示每次限 1500 字，完整检查请运行本地版。' } })
        if (!config.configured) return reply(res, 503, { ok: false, error: { code: config.keyType === 'agent_plan' ? 'AGENT_PLAN_KEY_NOT_SUPPORTED' : 'MODEL_NOT_CONFIGURED', message: '公开演示暂未接入模型，请运行本地版或稍后再试。' } })
        if (demoState.spentCny + 0.1 > demo.dailyBudgetCny) return reply(res, 429, { ok: false, error: { code: 'DEMO_BUDGET_EXHAUSTED', message: '今天的公开演示额度已用完，请明天再试。' } })
        const reservation = ledger.reserve('text')
        const result = await audit(input, config)
        ledger.settle(reservation, result.usage)
        const cost = estimateUsage(result.usage)
        demoState.spentCny += cost === null ? 0.1 : cost
        demoState.ips.set(ip, used + 1)
        result.budget = ledger.summary()
        return reply(res, 200, { ok: true, result, demo: { remainingCny: Number(Math.max(0, demo.dailyBudgetCny - demoState.spentCny).toFixed(6)), perIpRemaining: demo.perIp - used - 1 } })
      }
      const isChat = url.pathname === '/api/chat'
      const input = (isChat ? validateChatInput : validateInput)(await readJSON(req))
      if (!config.configured) return reply(res, 503, { ok: false, error: { code: config.keyType === 'agent_plan' ? 'AGENT_PLAN_KEY_NOT_SUPPORTED' : 'MODEL_NOT_CONFIGURED', message: '请配置普通方舟按量 API Key。Agent Plan／Coding Plan 套餐 Key 不能用于此小程序接口，当前转人工核验。' } })
      if (input.asset) input.asset = await inspect(input.asset)
      const reservation = ledger.reserve(isChat ? 'chat' : input.asset ? input.asset.type : 'text')
      // A single call only. If it fails, retain the reservation until actual usage is reconciled.
      const result = await (isChat ? chat : audit)(input, config)
      ledger.settle(reservation, result.usage)
      result.budget = ledger.summary()
      return reply(res, 200, { ok: true, result })
    } catch (cause) {
      const known = USER_ERROR_CODES.has(cause.code)
      const code = known ? cause.code : 'SERVICE_ERROR'
      const status = code === 'BUDGET_LIMIT' ? 429 : code.includes('MODEL') || code === 'INVALID_AI_OUTPUT' ? 502 : 400
      return reply(res, status, { ok: false, error: { code, message: known ? cause.message : '审核未能完成，请保留素材并人工核验。' } })
    } finally { active = false }
  })
  server.requestTimeout = 125000
  server.headersTimeout = 15000
  return { server, config, ledger }
}

if (require.main === module) {
  try {
    const { server, config } = createService()
    server.listen(config.port, config.host, () => {
      console.log('[言合] 本地审核服务：http://' + config.host + ':' + config.port)
      console.log('[言合] 普通按量 API：' + (config.configured ? '已配置，实际权限待调用验证' : '未配置；AI 请求会明确返回人工核验'))
      if (config.demoEnabled) console.log('[言合] 公开文字演示已开启：每日 ' + config.demoBudgetCny + ' 元，每 IP ' + config.demoPerIp + ' 次')
    })
    server.on('error', () => { console.error('[言合] 服务无法启动，请检查端口和配置。'); process.exitCode = 1 })
  } catch (cause) { console.error('[言合] ' + cause.message); process.exitCode = 1 }
}

module.exports = { createService, validateInput }
