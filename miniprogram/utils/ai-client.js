const { getConfig } = require('./client-config')
const cloud = require('./cloud-client')
const LIMITS = { image: 8 * 1024 * 1024, audio: 20 * 1024 * 1024, video: 20 * 1024 * 1024 }

function failure(code, message) { const error = new Error(message); error.code = code; return error }

function request(path, method, data) {
  return new Promise((resolve, reject) => {
    const config = getConfig()
    const header = { 'content-type': 'application/json' }
    if (config.accessToken) header['x-yanhe-token'] = config.accessToken
    wx.request({
      url: config.baseUrl + path, method, data, timeout: 120000, header,
      success(response) {
        const body = response.data
        if (response.statusCode < 200 || response.statusCode >= 300 || !body || body.ok !== true) {
          const error = body && body.error
          reject(failure(error && error.code || 'SERVICE_ERROR', error && error.message || '审核服务返回异常，请检查服务状态'))
          return
        }
        resolve(body)
      },
      fail(error) { reject(failure('NETWORK_ERROR', '未能连接审核服务。请确认服务地址、网络和小程序合法域名配置。' + (error.errMsg && /timeout/i.test(error.errMsg) ? '本次请求已超时。' : ''))) }
    })
  })
}

function readAsset(asset) {
  if (!asset) return Promise.resolve(undefined)
  if (!asset.path) return Promise.reject(failure('MEDIA_MISSING', '原素材已失效，请重新选择后再审核'))
  if (!LIMITS[asset.type] || !asset.size || asset.size > LIMITS[asset.type]) return Promise.reject(failure('MEDIA_TOO_LARGE', '素材超出大小限制或无法读取文件大小，请人工核验或重新选择'))
  if ((asset.type === 'audio' || asset.type === 'video') && asset.duration > 60) return Promise.reject(failure('MEDIA_TOO_LONG', '音频和视频限 60 秒内，请分段后重新选择'))
  return new Promise((resolve, reject) => {
    wx.getFileSystemManager().readFile({
      filePath: asset.path, encoding: 'base64',
      success(value) {
        if (!value.data || typeof value.data !== 'string') { reject(failure('MEDIA_READ_FAILED', '无法读取媒体文件，需要人工核验')); return }
        resolve({ type: asset.type, name: asset.name, mimeType: asset.mimeType, size: asset.size, duration: asset.duration || null, data: value.data })
      },
      fail() { reject(failure('MEDIA_READ_FAILED', '原素材无法读取，请重新选择；本次已转人工核验')) }
    })
  })
}

async function review(input) {
  if (getConfig().mode === 'cloud') return cloud.review(input)
  const asset = await readAsset(input.asset)
  const body = await request('/api/review', 'POST', { text: input.text, scene: input.scene, asset, violations: input.violations || [] })
  if (!body.result || typeof body.result !== 'object') throw failure('INVALID_RESULT', '服务未返回有效审核结果，需要人工核验')
  return body.result
}

async function chat(input) {
  const payload = require('./chat-state').validateInput(input)
  if (getConfig().mode === 'cloud') return cloud.chat(payload)
  const body = await request('/api/chat', 'POST', payload)
  return require('./chat-state').validateReply(body.result)
}
module.exports = { health: () => getConfig().mode === 'cloud' ? cloud.health() : request('/api/health', 'GET'), review, chat, LIMITS }
