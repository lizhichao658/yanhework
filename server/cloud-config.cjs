'use strict'
const { readConfig } = require('./config.cjs')

const ENV_ID = 'cloud1-d2gbs3fy2a2f716a3'
const APP_ID = 'wx69e2020322eeb528'
const WORKER_PROCESSING_MS = 45000
const WORKER_MODEL_TIMEOUT_MS = 35000
const WORKER_DOWNLOAD_TIMEOUT_MS = 10000
const WORKER_PROBE_TIMEOUT_MS = 5000
const WORKER_SDK_TIMEOUT_MS = 5000
function readCloudConfig(env = process.env) {
  const envId = env.CLOUDBASE_ENV_ID || ENV_ID
  const appId = env.YANHE_APP_ID || APP_ID
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(envId) || !/^wx[a-f0-9]{16}$/.test(appId)) throw new Error('云环境或小程序 AppID 配置无效')
  const allowedOpenids = new Set((env.YANHE_ALLOWED_OPENIDS || '').split(',').map(value => value.trim()).filter(Boolean))
  if ([...allowedOpenids].some(value => !/^[A-Za-z0-9_-]{1,128}$/.test(value))) throw new Error('测试成员标识配置无效')
  // Cloud functions use injected variables only. Never load a workstation .env.
  const ark = readConfig(Object.assign({}, env, { YANHE_HOST: '127.0.0.1', YANHE_PORT: '8009' }))
  ark.timeoutMs = WORKER_MODEL_TIMEOUT_MS
  return { envId, appId, allowedOpenids, enabled: env.YANHE_AI_ENABLED === '1', schedulerReady: env.YANHE_SCHEDULER_READY === '1', bootstrapEnabled: env.YANHE_ENABLE_ADMIN_BOOTSTRAP === '1', ark }
}
module.exports = { readCloudConfig, ENV_ID, APP_ID, WORKER_PROCESSING_MS, WORKER_MODEL_TIMEOUT_MS, WORKER_DOWNLOAD_TIMEOUT_MS, WORKER_PROBE_TIMEOUT_MS, WORKER_SDK_TIMEOUT_MS }
