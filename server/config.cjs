const fs = require('node:fs')
const path = require('node:path')

const DEFAULT_MODEL = 'doubao-seed-2-1-lite-260915'

function loadLocalEnv(env = process.env, file = path.join(__dirname, '..', '.env.local')) {
  if (!fs.existsSync(file)) return env
  const merged = Object.assign({}, env)
  fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach((line) => {
    const match = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (!match || merged[match[1]] !== undefined) return
    let value = match[2]
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1)
    merged[match[1]] = value
  })
  return merged
}

function readConfig(env = process.env) {
  const baseURL = (env.ARK_BASE_URL || 'https://ark.cn-beijing.volces.com/api/v3').replace(/\/$/, '')
  // This application uses ordinary pay-as-you-go inference, never an Agent Plan endpoint.
  if (baseURL !== 'https://ark.cn-beijing.volces.com/api/v3') throw new Error('当前版本仅支持普通方舟北京按量接口；不能使用 Agent Plan 地址')
  const models = {}
  for (const type of ['text', 'image', 'audio', 'video']) {
    models[type] = env['ARK_MODEL_' + type.toUpperCase()] || DEFAULT_MODEL
    if (models[type] !== DEFAULT_MODEL) throw new Error('当前预算与能力配置只核验了 doubao-seed-2-1-lite-260915，请先使用此模型')
  }
  const budget = env.REVIEW_BUDGET_CNY === undefined ? 30 : Number(env.REVIEW_BUDGET_CNY)
  if (!Number.isFinite(budget) || budget <= 0 || budget > 30) throw new Error('当前开发测试预算必须大于 0 且不超过 30 元')
  const host = env.YANHE_HOST || '127.0.0.1'
  const accessToken = env.YANHE_ACCESS_TOKEN || ''
  const apiKey = env.ARK_API_KEY || ''
  if (accessToken && apiKey && accessToken === apiKey) throw new Error('服务访问口令必须与模型 API Key 不同，不能把模型 Key 配置到客户端')
  if (!['127.0.0.1', 'localhost', '::1'].includes(host) && accessToken.length < 24) throw new Error('非本机服务必须配置至少 24 位独立访问口令；不能使用模型 Key 作为访问口令')
  const port = Number(env.YANHE_PORT || env.PORT || 8009)
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('服务端口配置无效')
  const keyType = env.ARK_KEY_TYPE || 'unconfigured'
  const demoEnabled = env.YANHE_PUBLIC_DEMO === '1'
  const demoBudgetCny = env.YANHE_DEMO_BUDGET_CNY === undefined ? 3 : Number(env.YANHE_DEMO_BUDGET_CNY)
  if (!Number.isFinite(demoBudgetCny) || demoBudgetCny <= 0 || demoBudgetCny > 30) throw new Error('公开演示预算必须大于 0 且不超过 30 元')
  const demoPerIp = env.YANHE_DEMO_PER_IP === undefined ? 3 : Number(env.YANHE_DEMO_PER_IP)
  if (!Number.isInteger(demoPerIp) || demoPerIp < 1 || demoPerIp > 50) throw new Error('公开演示的单 IP 次数必须为 1–50 的整数')
  return {
    host, port, baseURL, models, budget, accessToken, apiKey, keyType,
    configured: keyType === 'payg' && apiKey.length > 0,
    demoEnabled, demoBudgetCny, demoPerIp, demoOrigin: env.YANHE_DEMO_ORIGIN || '',
    trustProxy: env.YANHE_TRUST_PROXY === '1',
    webDir: env.YANHE_WEB_DIR || path.join(__dirname, '..', 'web'),
    runtimeDir: path.join(__dirname, 'runtime'),
    timeoutMs: 100000,
    fps: 1,
    maxOutputTokens: 2400,
    promptVersion: 'audit-v2'
  }
}

module.exports = { DEFAULT_MODEL, loadLocalEnv, readConfig }
