const { DICTIONARY_VERSION } = require('../../utils/engine-instance')
const config = require('../../utils/client-config')
const ai = require('../../utils/ai-client')
const { createInkMotion, initialInkMotionData } = require('../../utils/ink-motion')
const FIELDS = ['cloudEnvId', 'baseUrl', 'reviewer', 'accessToken']
const disconnected = () => ({ callerId: '', allowlistHint: '', health: null, serviceLabel: '尚未测试连接', connectionState: 'idle', modelItems: [], capabilityItems: [], errorMsg: '' })

Page({
  data: { ...initialInkMotionData(), dictionaryVersion: DICTIONARY_VERSION, mode: 'cloud', modeItems: ['本地 / HTTP 服务', '微信云开发'], modeIndex: 1, baseUrl: '', cloudEnvId: '', reviewer: '', accessToken: '', busy: false, showAdvanced: false, ...disconnected() },
  onLoad() { this._ink = createInkMotion(this); this._ink.init() },
  onShow() {
    if (this._ink) this._ink.onShow()
    this._connectionRequestId = (this._connectionRequestId || 0) + 1
    const current = config.getConfig()
    this.setData(Object.assign({}, current, disconnected(), { modeIndex: current.mode === 'cloud' ? 1 : 0, showAdvanced: false, busy: false }))
  },
  onModeChange(event) {
    const modeIndex = Number(event.detail.value)
    if (modeIndex !== 0 && modeIndex !== 1) return
    this._connectionRequestId = (this._connectionRequestId || 0) + 1
    this.setData(Object.assign(disconnected(), { modeIndex, mode: modeIndex === 1 ? 'cloud' : 'local', busy: false }))
  },
  onConfigInput(event) {
    const field = event.currentTarget.dataset.field
    if (FIELDS.indexOf(field) < 0) return
    const update = { [field]: event.detail.value }
    if (field === 'cloudEnvId' || field === 'baseUrl' || field === 'accessToken') {
      this._connectionRequestId = (this._connectionRequestId || 0) + 1
      Object.assign(update, disconnected(), { busy: false })
    }
    this.setData(update)
  },
  toggleAdvanced() { this.setData({ showAdvanced: !this.data.showAdvanced }) },
  onHide() { if (this._ink) this._ink.onHide() },
  onUnload() { if (this._ink) this._ink.dispose(); this._connectionRequestId = (this._connectionRequestId || 0) + 1 },
  onPageScroll(event) { if (this._ink) this._ink.onScroll(event) },
  onMotionPreference(event) {
    if (!this._ink) return
    const result = this._ink.setReducedMotion(!!event.detail.value)
    if (!result.saved) wx.showToast({ title: '本页已应用，偏好未能保存', icon: 'none' })
  },
  openReview() { wx.switchTab({ url: '/pages/check/index' }) },
  saveConfig() {
    try {
      config.saveConfig({ mode: this.data.mode, baseUrl: this.data.baseUrl, cloudEnvId: this.data.cloudEnvId, reviewer: this.data.reviewer, accessToken: this.data.accessToken })
      this.setData({ errorMsg: '' })
      wx.showToast({ title: '已保存本机设置', icon: 'success' })
      return true
    } catch (error) { this.setData({ errorMsg: error.message || '保存失败' }); return false }
  },
  async testConnection() {
    if (this.data.busy || !this.saveConfig()) return
    const requestId = this._connectionRequestId = (this._connectionRequestId || 0) + 1
    const cloudMode = this.data.mode === 'cloud'
    this.setData(Object.assign(disconnected(), { busy: true, connectionState: 'checking', serviceLabel: '正在检查连接…' }))
    try {
      const health = await ai.health()
      if (requestId !== this._connectionRequestId) return
      const ready = cloudMode ? health.ready === true && health.allowed !== false : health.configured === true
      const serviceLabel = cloudMode
        ? health.allowed === false ? '已连接 · 当前用户尚未获准审核' : health.ready === true ? '已连接 · 云审核已就绪' : '已连接 · 云审核暂不可用'
        : ready ? '已连接 · 服务已配置' : '已连接 · AI 审核暂不可用'
      this.setData({
        health, serviceLabel, connectionState: ready ? 'ready' : 'unavailable',
        callerId: cloudMode && typeof health.callerId === 'string' ? health.callerId : '',
        allowlistHint: cloudMode ? health.message || (health.allowed ? '当前用户已在审核白名单中。' : '请联系体验管理员确认审核权限；下方标识可用于开通权限。') : '',
        modelItems: Object.keys(health.models || {}).map(key => ({ key, label: { text: '文字', image: '图片', audio: '音频', video: '视频' }[key] || key, value: health.models[key] || '未配置' })),
        capabilityItems: Object.keys(health.capabilities || {}).map(key => ({ key, value: typeof health.capabilities[key] === 'string' ? health.capabilities[key] : JSON.stringify(health.capabilities[key]) }))
      })
    } catch (error) {
      if (requestId === this._connectionRequestId) this.setData({ serviceLabel: '暂未连接审核服务', connectionState: 'error', errorMsg: error.message || '无法连接审核服务，请稍后再试或联系体验管理员。' })
    } finally { if (requestId === this._connectionRequestId) this.setData({ busy: false }) }
  },
  onShareAppMessage() { return { title: '言合 · 使用说明与服务设置', path: '/pages/about/index' } }
})
