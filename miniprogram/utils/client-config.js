const KEY = 'yanhe.client.config.v2'
const DEFAULTS = { mode: 'cloud', baseUrl: 'http://127.0.0.1:8009', cloudEnvId: 'cloud1-d2gbs3fy2a2f716a3', reviewer: '', accessToken: '' }

function getConfig() {
  try {
    const stored = wx.getStorageSync(KEY)
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return Object.assign({}, DEFAULTS)
    const current = Object.assign({}, DEFAULTS, stored)
    // Earlier HTTP installations stored their address before service modes existed.
    if (stored.mode === undefined && typeof stored.baseUrl === 'string' && stored.baseUrl.trim()) current.mode = 'local'
    return current
  } catch (e) { return Object.assign({}, DEFAULTS) }
}

function saveConfig(value) {
  const previous = getConfig()
  const mode = value.mode === undefined ? previous.mode : value.mode
  if (mode !== 'local' && mode !== 'cloud') throw new Error('请选择有效的服务模式')
  const baseUrl = String(value.baseUrl === undefined ? previous.baseUrl : value.baseUrl).trim().replace(/\/+$/, '')
  if (mode === 'local' && !/^https?:\/\/[^\s?#]+$/i.test(baseUrl)) throw new Error('服务地址需以 http:// 或 https:// 开头，不要填写 API Key')
  const cloudEnvId = String(value.cloudEnvId === undefined ? previous.cloudEnvId : value.cloudEnvId).trim()
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/.test(cloudEnvId)) throw new Error('云环境 ID 只能包含字母、数字、下划线和连字符')
  const accessToken = String(value.accessToken || '').trim()
  if (/[\r\n]/.test(accessToken)) throw new Error('访问令牌不能包含换行')
  const config = { mode, baseUrl, cloudEnvId, reviewer: String(value.reviewer || '').trim().slice(0, 40), accessToken }
  wx.setStorageSync(KEY, config)
  return config
}

module.exports = { getConfig, saveConfig }
