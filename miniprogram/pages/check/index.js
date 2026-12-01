const { engine, DICTIONARY_VERSION } = require('../../utils/engine-instance')
const { MAX_INPUT_LENGTH } = require('../../utils/rule-engine')
const flow = require('../../utils/review-workflow')
const ai = require('../../utils/ai-client')
const cases = require('../../utils/case-store')
const { createCaseSync } = require('../../utils/case-sync')
const { getConfig } = require('../../utils/client-config')
const { exportReport, copyReport: copyReportText } = require('../../utils/report-export')
const { createInkMotion, initialInkMotionData } = require('../../utils/ink-motion')
const chatState = require('../../utils/chat-state')
const SCENES = [{ key: 'laozihao', label: '老字号' }, { key: 'feiyi', label: '非遗' }, { key: 'other', label: '地方商家' }]
const SAMPLES = [
  { label: '宣传风险', text: '【虚构测试】青禾糕点，百年传承，全国销量第一，全网最低价，限时抢购。' },
  { label: '日常介绍', text: '【虚构测试】青禾手作今日上新，介绍制作过程与原料，具体规格、价格和活动条件请查看商品页。' }
]
const MODALITIES = [{ key: 'text', label: '文字', icon: '文' }, { key: 'image', label: '图片', icon: '图' }, { key: 'audio', label: '音频', icon: '声' }, { key: 'video', label: '视频', icon: '影' }]
const PLATFORM_NAMES = { xhs: '小红书', douyin: '抖音', wechat: '微信' }
const DECISIONS = [
  { key: 'no_issue_found', label: '核验后未发现问题' }, { key: 'change_required', label: '需要修改' },
  { key: 'evidence_required', label: '仍需补充依据' }, { key: 'not_applicable', label: '不适用于本素材' }
]
let caseSyncInstance = null
function cloudCaseSync() {
  if (caseSyncInstance) return caseSyncInstance
  if (typeof wx === 'undefined' || !wx.cloud || typeof wx.cloud.callFunction !== 'function') return null
  caseSyncInstance = createCaseSync({
    call: (action, data) => new Promise((resolve, reject) => {
      wx.cloud.callFunction({ name: 'yanheGateway', data: Object.assign({ action }, data), success: response => resolve(response.result), fail: reject })
    })
  })
  return caseSyncInstance
}
const PROVIDER = { not_run: 'AI 未运行', completed: 'AI 已返回分析', failed: 'AI 未完成 · 已转人工' }
const COVERAGE_TASKS = ['AI_PARTIAL_COVERAGE', 'IMAGE_RECOGNITION_CHECK', 'AUDIO_RECOGNITION_CHECK', 'VIDEO_SAMPLING_GAP']
const COVERAGE_NAMES = { text: '文字', image: '画面', visual: '画面', audio: '音轨', note: '覆盖说明', videoSampling: '画面采样', fullDuration: '整段覆盖', sampled: '画面抽样', fps: '采样频率' }
const COVERAGE_VALUES = { not_started: '尚未检查', partial: '部分覆盖', completed_for_declared_scope: '已检查声明范围', not_applicable: '不适用', sampled: '按采样分析', provided: '已提供', model_reviewed: '模型已分析，仍需对照原件核验', not_verified: '尚未验证' }
function coverageItemsFor(session) {
  const details = session.coverageDetails || {}
  return Object.keys(details).filter(key => {
    if (details[key] === null || details[key] === undefined) return false
    if (['fullDuration', 'sampled', 'fps', 'videoSampling'].indexOf(key) >= 0 && session.modality !== 'video' && !(key === 'fullDuration' && session.modality === 'audio')) return false
    return !(session.modality === 'text' && ['visual', 'image', 'audio'].indexOf(key) >= 0)
  }).map(key => {
    const raw = details[key]
    let value = typeof raw === 'string' ? COVERAGE_VALUES[raw] || raw : JSON.stringify(raw)
    if (key === 'fullDuration') value = raw === true ? '服务声明已覆盖，仍需人工核验' : '尚未确认完整覆盖'
    else if (key === 'sampled') value = raw === true ? '按抽样分析，可能遗漏短暂内容' : '服务未声明采用画面抽样'
    else if (key === 'fps' && typeof raw === 'number') value = '每秒 ' + raw + ' 帧，不代表全片覆盖'
    else if (typeof raw === 'boolean') value = raw ? '是' : '否'
    return { key, label: COVERAGE_NAMES[key] || key, value }
  })
}
function nextStep(session, status) {
  if (status.needsRecheck) return { title: '修改已保留，下一步复检', text: '点击上方“规则复检”，再核对当前稿及平台稿的待办。' }
  if (session.provider.status === 'failed') return { title: '审核未完成，先处理人工待办', text: '查看具体原因与待核验范围；服务恢复后可重新提交。' }
  if (session.provider.status === 'not_run') return { title: '本地初筛完成，语义仍需核验', text: '先查看具体线索；可继续提交 AI 审核，或逐项人工核验并记录依据。' }
  if (status.pendingCount) return { title: '先核事实，再修改表达', text: '下方仍有 ' + status.pendingCount + ' 项待办。基础核验也需逐项处理，展开后可记录依据。' }
  if (session.confirmed) return { title: '本轮已确认，可保存与导出', text: '保留本轮 Word 和完整记录；后续修改会使旧确认失效。' }
  return { title: '待办已处理，请记录本轮确认', text: '检查当前稿与覆盖范围后，前往“保存与导出”记录人工确认。' }
}
function dateText(value) { const date = new Date(value); return isNaN(date.getTime()) ? '' : date.toLocaleString() }
function locationText(value) {
  if (!value) return '整件素材'
  if (typeof value === 'string') return value
  if (value.label) return value.label
  if (value.startSeconds !== undefined) return value.startSeconds + '—' + (value.endSeconds === undefined ? value.startSeconds : value.endSeconds) + ' 秒（候选定位）'
  if (value.start !== undefined) return '位置 ' + value.start + '—' + (value.end === undefined ? value.start : value.end)
  return JSON.stringify(value)
}
function segments(text, hits) {
  const result = []; let cursor = 0
  ;(hits || []).slice().sort((a, b) => a.start - b.start).forEach(hit => {
    const start = Math.max(cursor, hit.start)
    if (start > cursor) result.push({ id: result.length, text: text.slice(cursor, start), className: '' })
    if (hit.end > start) { result.push({ id: result.length, text: text.slice(start, hit.end), className: 'hit-' + hit.riskLevel }); cursor = hit.end }
  })
  if (cursor < text.length) result.push({ id: result.length, text: text.slice(cursor), className: '' })
  return result
}
function mimeFor(type, name) {
  const ext = (name.split('.').pop() || '').toLowerCase()
  const known = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', mp4: 'video/mp4', mov: 'video/quicktime' }
  return known[ext] || (type === 'image' ? 'image/jpeg' : type === 'video' ? 'video/mp4' : 'application/octet-stream')
}
function isDevtools() {
  try { if (wx.getDeviceInfo && wx.getDeviceInfo().platform === 'devtools') return true } catch (_) { /* Older base library. */ }
  try { return !!(wx.getSystemInfoSync && wx.getSystemInfoSync().platform === 'devtools') } catch (_) { return false }
}
Page({
  data: {
    ...initialInkMotionData(),
    showChat: false, chatBusy: false, chatQuestion: '', chatError: '', chatItems: [], chatPrompts: ['这次最需要先核验什么？', '哪些活动条件还需要补充依据？', '请按已有事实改写当前稿，保持自然简洁。'],
    scenes: SCENES, samples: SAMPLES, modalities: MODALITIES, scene: 'laozihao', modality: 'text', text: '', charCount: 0,
    maxInputLength: MAX_INPUT_LENGTH, dictionaryVersion: DICTIONARY_VERSION, asset: null, session: null, status: null,
    busy: false, exporting: false, exportFormat: '', exportMsg: '', exportFailed: false, errorMsg: '', serviceLabel: '正在检查服务', serviceState: 'unknown', serviceHint: '', health: null, findings: [], manualTasks: [], priorityTasks: [], coverageTasks: [], resolvedTasks: [], coveragePendingCount: 0, suggestions: [], platforms: [], selectedPlatform: 'xhs', events: [], segments: [],
    showCoverageTasks: false, showResolvedTasks: false, showSource: false, showCoverage: false, showAnnotations: false, nextStep: null, sourceText: '', extractedText: '',
    audioPlaying: false, savedAt: '', loadedMedia: false, showHistory: false, isDevtools: false
  },
  onLoad() { this._session = null; this._requestId = 0; this._healthRequestId = 0; this._ink = createInkMotion(this); this._ink.init(); this.setData({ isDevtools: isDevtools() }) },
  onShow() {
    if (this._ink) this._ink.onShow()
    const saved = cases.consumeOpen()
    const storageWarning = cases.takeWarning()
    if (saved) {
      const text = saved.draftText || saved.originalText || ''
      const modality = saved.modality || saved.asset && saved.asset.type || 'text'
      this.clearCurrentReview({ text, scene: saved.scene || 'other', modality, asset: modality === 'text' ? null : saved.asset || null, loadedMedia: modality !== 'text', savedAt: '已打开本地案例' })
      this.renderSession(saved)
    }
    if (storageWarning) this.setData({ errorMsg: storageWarning })
    this.checkHealth()
  },
  onHide() { if (this._ink) this._ink.onHide(); this.commitDraft(); this.stopAudio() },
  onUnload() { if (this._ink) this._ink.dispose(); this._requestId += 1; this._healthRequestId += 1; this.stopAudio(); if (this._audio) this._audio.destroy() },
  onPageScroll(event) { if (this._ink) this._ink.onScroll(event) },
  playInkKite() { if (this._ink) this._ink.tapKite() },
  async checkHealth() {
    const config = getConfig()
    const requestId = ++this._healthRequestId
    const currentTarget = () => {
      const current = getConfig()
      return requestId === this._healthRequestId && current.mode === config.mode && (config.mode === 'cloud' ? current.cloudEnvId === config.cloudEnvId : current.baseUrl === config.baseUrl && current.accessToken === config.accessToken)
    }
    try {
      const health = await ai.health()
      if (!currentTarget()) return
      if (config.mode === 'cloud') {
        const ready = health.allowed !== false && health.ready === true
        this.setData({ health, serviceState: ready ? 'ready' : 'waiting', serviceLabel: health.allowed === false ? '当前账号尚未获准 AI 审核' : ready ? '云端 AI 审核已就绪' : '云端 AI 审核尚未就绪', serviceHint: ready ? '' : health.message || '请在“说明”页查看连接与使用权限；本地初筛仍可使用。' })
      } else this.setData({ health, serviceState: health.configured ? 'ready' : 'waiting', serviceLabel: health.configured ? '审核服务已配置' : '服务在线 · AI 尚未配置', serviceHint: health.configured ? '' : '可先使用本地规则初筛，或在“说明”页检查服务。' })
    }
    catch (error) { if (currentTarget()) this.setData({ health: null, serviceState: 'offline', serviceLabel: '服务未连接 · 可先本地初筛', serviceHint: '在“说明”页测试连接并查看原因。' }) }
  },
  openSettings() { wx.switchTab({ url: '/pages/about/index' }) },
  onTextInput(event) {
    const text = event.detail.value || ''
    this.setData({ text, charCount: text.length, errorMsg: '', savedAt: '' })
    if (this._session && text !== this._session.draftText) {
      // Record one draft revision on blur/action instead of serializing an event on every keystroke.
      const status = Object.assign({}, flow.deriveStatus(this._session), { label: '修改后待复检', needsRecheck: true, canConfirm: false })
      this.setData({ session: Object.assign({}, this._session, { confirmed: false, needsRecheck: true }), status, nextStep: nextStep(this._session, status), segments: [], chatItems: this.data.chatItems.map(item => Object.assign({}, item, { canApply: false, stale: true })) })
    } else if (this._session) this.renderSession(this._session)
  },
  commitDraft() { if (this._session && this.data.text !== this._session.draftText) this.renderSession(flow.editDraft(this._session, this.data.text)) },
  selectScene(event) {
    if (this.data.busy || this.data.chatBusy || event.currentTarget.dataset.scene === this.data.scene) return
    this.clearCurrentReview({ scene: event.currentTarget.dataset.scene, text: this.data.text, asset: this.data.asset, modality: this.data.modality })
  },
  selectModality(event) {
    if (this.data.busy || this.data.chatBusy) return
    const modality = event.currentTarget.dataset.type
    if (!MODALITIES.some(item => item.key === modality) || modality === this.data.modality) return
    this.clearCurrentReview({ modality })
  },
  clearCurrentReview(overrides = {}) {
    this._requestId += 1
    this.stopAudio(); this._session = null
    const next = Object.assign({
      text: '', charCount: 0, asset: null, session: null, status: null, providerLabel: PROVIDER.not_run,
      findings: [], manualTasks: [], priorityTasks: [], coverageTasks: [], resolvedTasks: [], coveragePendingCount: 0, suggestions: [], platforms: [], lawArticles: [], selectedPlatform: 'xhs', events: [], segments: [], coverageItems: [],
      showCoverageTasks: false, showResolvedTasks: false, showSource: false, showCoverage: false, showAnnotations: false, nextStep: null, sourceText: '', extractedText: '',
      showChat: false, chatBusy: false, chatQuestion: '', chatError: '', chatItems: [],
      errorMsg: '', savedAt: '', loadedMedia: false, showHistory: false, busy: false,
      exporting: false, exportFormat: '', exportMsg: '', exportFailed: false
    }, overrides)
    next.charCount = next.text.length
    this.setData(next)
  },
  useSample(event) {
    if (this.data.busy || this.data.chatBusy) return
    const sample = SAMPLES[Number(event.currentTarget.dataset.index)]
    if (!sample) return
    this.clearCurrentReview({ text: sample.text, modality: 'text' })
  },
  chooseAsset() {
    if (this.data.busy || this.data.chatBusy || this.data.modality === 'text') return
    const type = this.data.modality
    if (type === 'video' && this.data.isDevtools) return this.chooseVideoFile()
    const selectionId = ++this._requestId
    this.setData({ errorMsg: '' })
    try {
      if (type === 'audio') {
        wx.chooseMessageFile({ count: 1, type: 'file', extension: ['mp3', 'wav', 'm4a', 'aac', 'ogg'], success: result => this.acceptSelection(type, result, selectionId), fail: error => this.selectionError(error, selectionId) })
        return
      }
      if (typeof wx.chooseMedia !== 'function') throw new Error('当前环境不支持相册选择，请更新微信或使用视频文件入口')
      wx.chooseMedia({ count: 1, mediaType: [type], sourceType: ['album', 'camera'], maxDuration: 60, sizeType: ['original'], success: result => this.acceptSelection(type, result, selectionId), fail: error => this.selectionError(error, selectionId) })
    } catch (error) { this.selectionError(error, selectionId) }
  },
  chooseVideoFile() {
    if (this.data.busy || this.data.chatBusy || this.data.modality !== 'video') return
    const selectionId = ++this._requestId
    this.setData({ errorMsg: '' })
    try {
      if (typeof wx.chooseMessageFile !== 'function') throw new Error('当前环境不支持文件选择，请更新微信或开发者工具')
      const options = { count: 1, type: 'video', success: result => this.acceptSelection('video', result, selectionId), fail: error => this.selectionError(error, selectionId) }
      wx.chooseMessageFile(options)
    } catch (error) { this.selectionError(error, selectionId) }
  },
  acceptSelection(type, result, selectionId) {
    if (selectionId !== undefined && selectionId !== this._requestId || this.data.modality !== type || this.data.busy) return
    const file = result && result.tempFiles && result.tempFiles[0]
    const filePath = file && (file.tempFilePath || file.path)
    if (typeof filePath !== 'string' || !filePath.trim()) {
      this.selectionError({ errMsg: '选择器未返回可读取的文件，请重新选择' })
      return
    }
    const originalName = typeof file.name === 'string' ? file.name.trim() : ''
    let name = originalName || filePath.replace(/\\/g, '/').split('/').pop() || (type === 'image' ? '图片.jpg' : type === 'video' ? '视频.mp4' : '音频文件')
    if (type === 'video' && originalName && /\.[a-z0-9]+$/i.test(originalName) && !/\.(mp4|mov)$/i.test(originalName)) {
      this.setData({ errorMsg: '请选择 MP4 或 MOV 视频；其他格式请先转换。视频最多 20 MB / 60 秒。' })
      return
    }
    if (type === 'video' && !originalName && !/\.(mp4|mov)$/i.test(name)) name = '视频.mp4'
    return this.acceptAsset({ type, path: filePath, name, size: file.size, duration: file.duration || null, mimeType: mimeFor(type, name) })
  },
  selectionError(error, selectionId) {
    if (selectionId !== undefined && selectionId !== this._requestId) return
    const detail = String(error && (error.errMsg || error.message) || '').slice(0, 160)
    if (/cancel/i.test(detail)) return
    const hint = this.data.modality === 'video' ? this.data.isDevtools ? '请重新选择电脑上的 MP4 / MOV 视频。' : '可改用“从聊天文件选择视频”，或检查微信的相册权限。' : '请确认微信文件访问权限后重试。'
    this.setData({ errorMsg: '未能读取所选文件。' + hint + (detail ? ' 原因：' + detail : '') })
  },
  async acceptAsset(asset) {
    if (this.data.asset || this._session) this.clearCurrentReview()
    const requestId = ++this._requestId
    this.stopAudio(); this._session = null
    this.setData({ busy: true, session: null, status: null, savedAt: '', errorMsg: '', loadedMedia: false })
    try {
      if (!asset.size) { const info = await new Promise((resolve, reject) => wx.getFileSystemManager().getFileInfo({ filePath: asset.path, success: resolve, fail: reject })); asset.size = info.size }
      if (asset.type === 'audio') asset.duration = await this.probeAudio(asset.path)
      if (asset.type === 'video' && !asset.duration) asset.duration = await this.probeVideo(asset.path)
      if (requestId !== this._requestId) return
      asset.sizeLabel = (asset.size / 1024 / 1024).toFixed(2) + ' MB'
      asset.durationLabel = asset.duration ? Math.ceil(asset.duration) + ' 秒' : asset.type === 'image' ? '' : '时长待服务端验证'
      this.setData({ asset })
      const issue = this.assetIssue(asset)
      if (issue) {
        const session = flow.createSession({ text: this.data.text, scene: this.data.scene, asset, analysis: engine.analyze(this.data.text, { scene: this.data.scene }) })
        this.renderSession(flow.providerFailure(session, issue.code, issue.message)); this.setData({ errorMsg: issue.message })
      }
    } catch (error) {
      if (requestId !== this._requestId) return
      const message = '无法读取所选素材元信息，当前素材需要人工核验；请重新选择有效文件后再尝试 AI 审核。'
      this.setData({ asset: Object.assign({}, asset, { sizeLabel: '文件信息未能读取', durationLabel: '待人工核验' }) })
      const session = flow.createSession({ text: this.data.text, scene: this.data.scene, asset, analysis: engine.analyze(this.data.text, { scene: this.data.scene }) })
      this.renderSession(flow.providerFailure(session, 'MEDIA_METADATA_FAILED', message))
      this.setData({ errorMsg: message })
    }
    finally { if (requestId === this._requestId) this.setData({ busy: false }) }
  },
  probeVideo(path) {
    // DevTools may not implement getVideoInfo callbacks. Cloud ffprobe remains
    // authoritative for the actual media type and duration before model calls.
    if (this.data.isDevtools || typeof wx.getVideoInfo !== 'function') return Promise.resolve(null)
    return new Promise(resolve => {
      let done = false
      const finish = duration => { if (done) return; done = true; clearTimeout(timer); resolve(duration > 0 && isFinite(duration) ? duration : null) }
      const timer = setTimeout(() => finish(null), 2000)
      try { wx.getVideoInfo({ src: path, success: info => finish(info && info.duration), fail: () => finish(null) }) } catch (_) { finish(null) }
    })
  },
  probeAudio(path) {
    return new Promise(resolve => {
      const audio = wx.createInnerAudioContext(); let done = false; let timer
      const finish = duration => { if (done) return; done = true; clearTimeout(timer); audio.destroy(); resolve(duration > 0 && isFinite(duration) ? duration : null) }
      audio.onCanplay(() => { const duration = audio.duration; if (duration > 0) finish(duration); else setTimeout(() => finish(audio.duration), 700) })
      audio.onError(() => finish(null)); timer = setTimeout(() => finish(audio.duration), 2000); audio.src = path
    })
  },
  assetIssue(asset) {
    if (!asset) return { code: 'MEDIA_MISSING', message: '请先选择需要审核的素材' }
    if (!asset.size || asset.size > ai.LIMITS[asset.type]) return { code: 'MEDIA_TOO_LARGE', message: '素材超出限制：图片 8 MB，音频、视频 20 MB。请压缩或分段；当前需要人工核验。' }
    if (asset.type !== 'image' && asset.duration > 60) return { code: 'MEDIA_TOO_LONG', message: '素材超过 60 秒，请分段后重新选择；当前需要人工核验。' }
    return null
  },
  removeAsset() { if (this.data.busy || this.data.chatBusy) return; this.clearCurrentReview() },
  previewImage() { if (this.data.asset) wx.previewImage({ urls: [this.data.asset.path] }) },
  toggleAudio() {
    if (!this.data.asset) return
    if (this.data.audioPlaying) { this.stopAudio(); return }
    if (!this._audio) {
      this._audio = wx.createInnerAudioContext()
      this._audio.onEnded(() => this.setData({ audioPlaying: false }))
      this._audio.onError(() => this.setData({ audioPlaying: false, errorMsg: '音频回放失败，文件可能已失效，请重新选择' }))
    }
    this._audio.src = this.data.asset.path; this._audio.play(); this.setData({ audioPlaying: true })
  },
  stopAudio() { if (this._audio) this._audio.stop(); this.setData({ audioPlaying: false }) },
  validateInput() {
    if (!this.data.text.trim() && !this.data.asset) { this.setData({ errorMsg: '请输入文字或选择一种素材' }); return false }
    if (this.data.text.length > MAX_INPUT_LENGTH) { this.setData({ errorMsg: '文字限 ' + MAX_INPUT_LENGTH + ' 字，请分段审核' }); return false }
    if (this.data.modality !== 'text' && !this.data.asset) { this.setData({ errorMsg: '请先选择对应素材' }); return false }
    return true
  },
  prepareSession() {
    this.commitDraft()
    const analysis = engine.analyze(this.data.text, { scene: this.data.scene })
    return this._session ? this.recheckAll(this._session, analysis) : flow.createSession({ text: this.data.text, scene: this.data.scene, asset: this.data.asset, analysis })
  },
  recheckAll(session, analysis) {
    const platformAnalyses = {}
    Object.keys(PLATFORM_NAMES).forEach(key => {
      const text = session.platforms && session.platforms[key]
      if (typeof text === 'string' && text.trim()) platformAnalyses[key] = engine.analyze(text, { scene: session.scene })
    })
    return flow.recheckSession(session, analysis || engine.analyze(session.draftText, { scene: session.scene }), platformAnalyses)
  },
  runLocal() {
    if (this.data.busy || this.data.chatBusy || !this.validateInput()) return
    this.renderSession(this.prepareSession()); this.setData({ savedAt: '' })
    wx.showToast({ title: this.data.asset ? '仅检查附带文字' : '本地初筛已完成', icon: 'none' })
  },
  async runAI() {
    if (this.data.busy || this.data.chatBusy || !this.validateInput()) return
    this.stopAudio(); let session = this.prepareSession(); this.renderSession(session)
    const issue = this.data.asset && this.assetIssue(this.data.asset)
    if (issue) { this.renderSession(flow.providerFailure(session, issue.code, issue.message)); this.setData({ errorMsg: issue.message }); return }
    const requestId = ++this._requestId
    this.setData({ busy: true, errorMsg: '', savedAt: '' })
    try {
      const result = await ai.review({ text: session.draftText || this.data.text, scene: this.data.scene, asset: this.data.asset, violations: session.analysis && session.analysis.violations })
      if (requestId !== this._requestId) return
      session = flow.attachProvider(session, result)
      if (session.provider.status === 'completed') session = this.recheckAll(session)
      this.renderSession(session)
      wx.showToast({ title: session.lastError ? session.lastError.message : '分析已返回，请处理待核验项', icon: 'none' })
    } catch (error) {
      if (requestId !== this._requestId) return
      this.renderSession(flow.providerFailure(session, error.code || 'AI_FAILED', error.message || 'AI 未完成，请人工核验'))
      this.setData({ errorMsg: error.message || 'AI 未完成，已生成人工核验项' })
    } finally { if (requestId === this._requestId) this.setData({ busy: false }) }
  },
  renderSession(session) {
    const isNewSession = !this._session || this._session.id !== session.id
    this._session = session
    const tasks = (session.manualTasks || []).map(task => Object.assign({}, task, { locationText: locationText(task.location), decisionLabel: (DECISIONS.find(decision => decision.key === task.decision) || {}).label || '', pending: task.status === 'pending' }))
    const activeTasks = tasks.filter(task => task.status !== 'superseded')
    const isCoverageTask = task => task.source === 'coverage' && COVERAGE_TASKS.indexOf(task.reasonCode) >= 0
    const priorityTasks = activeTasks.filter(task => task.pending && !isCoverageTask(task))
    const coverageTasks = activeTasks.filter(task => task.pending && isCoverageTask(task))
    const status = flow.deriveStatus(session)
    const providerCompleted = !!(session.provider && session.provider.status === 'completed')
    const aiPlatforms = Object.keys(PLATFORM_NAMES).some(key => {
      const value = (session.platforms || {})[key]
      const text = typeof value === 'string' ? value : ((value && value.text) || '')
      return !!(text || '').trim()
    })
    const aiSuggestions = (session.suggestions || []).some(item => item.source === 'ai' && item.status !== 'superseded')
    const lawContext = (session.provider && session.provider.lawContext) || null
    const lawArticles = lawContext && Array.isArray(lawContext.articles)
      ? lawContext.articles.map((item, index) => ({ key: item.law + '-' + item.article + '-' + index, lawName: item.lawName || item.law, article: item.article, metaText: [item.version, item.effectiveDate ? item.effectiveDate + ' 施行' : ''].filter(Boolean).join(' · ') }))
      : []
    this.setData({
      session, status, nextStep: nextStep(session, status), providerLabel: PROVIDER[session.provider && session.provider.status] || 'AI 未运行',
      aiDraft: !!(providerCompleted && (aiPlatforms || aiSuggestions)), aiModel: (session.provider && session.provider.model) || '',
      lawArticles,
      text: session.draftText === undefined ? this.data.text : session.draftText, charCount: (session.draftText || '').length,
      findings: (session.findings || []).filter(item => !item.stale && item.status !== 'superseded').map(item => Object.assign({}, item, { locationText: locationText(item.location), levelLabel: item.riskLevel === 'high' ? '高关注' : item.riskLevel === 'medium' ? '需核验' : '提示' })),
      manualTasks: activeTasks, priorityTasks, coverageTasks, coveragePendingCount: coverageTasks.length, resolvedTasks: activeTasks.filter(task => !task.pending),
      showCoverageTasks: isNewSession ? priorityTasks.length === 0 && coverageTasks.length > 0 : this.data.showCoverageTasks,
      showResolvedTasks: isNewSession ? false : this.data.showResolvedTasks,
      showSource: isNewSession ? false : this.data.showSource, showCoverage: isNewSession ? false : this.data.showCoverage, showAnnotations: isNewSession ? false : this.data.showAnnotations,
      selectedPlatform: isNewSession ? 'xhs' : this.data.selectedPlatform,
      sourceText: session.originalText || '', extractedText: session.provider.extractedText || '',
      chatItems: chatState.entries(session).map(item => Object.assign({}, item, { canApply: chatState.canApply(session, item), stale: !item.appliedAt && !chatState.canApply(session, item) })),
      suggestions: (session.suggestions || []).filter(item => item.status !== 'superseded').map(item => Object.assign({}, item, { decisionLabel: item.decision === 'accept' ? '已采纳' : item.decision === 'reject' ? '已否决' : item.decision === 'edit' ? '已编辑采纳' : '待决定' })),
      platforms: Object.keys(PLATFORM_NAMES).map(key => {
        const value = (session.platforms || {})[key]
        const text = typeof value === 'string' ? value : ((value && value.text) || '')
        return { key, label: PLATFORM_NAMES[key], text, aiGenerated: !!(providerCompleted && text.trim()) }
      }),
      events: (session.events || []).slice(-15).reverse().map((event, index) => ({ id: event.id || index, type: event.type || event.action || '操作', text: event.message || event.note || event.description || JSON.stringify(event.detail || event.details || {}), time: dateText(event.at || event.createdAt || event.timestamp) })),
      segments: session.needsRecheck ? [] : segments(session.draftText || '', session.analysis && session.analysis.violations),
      coverageItems: coverageItemsFor(session),
      errorMsg: session.lastError && session.lastError.message || ''
    })
  },
  decideTask(event) {
    if (this.data.busy || this.data.chatBusy || !this._session) return
    this.commitDraft()
    const id = event.currentTarget.dataset.id
    wx.showActionSheet({ itemList: DECISIONS.map(item => item.label), success: choice => {
      const decision = DECISIONS[choice.tapIndex]
      wx.showModal({ title: decision.label, editable: true, placeholderText: '填写已核对的证据、修改要求或未解决原因', content: '', confirmText: '记录核验', success: answer => {
        if (!answer.confirm) return
        this.renderSession(flow.decideTask(this._session, id, { decision: decision.key, note: (answer.content || '').trim(), reviewer: getConfig().reviewer || '本机审核人（未命名）' })); this.setData({ savedAt: '' })
      } })
    } })
  },
  decideSuggestion(event) {
    if (this.data.busy || this.data.chatBusy || !this._session) return
    this.commitDraft()
    const { id, decision } = event.currentTarget.dataset
    const suggestion = this._session.suggestions.find(item => item.id === id)
    if (!suggestion) return
    if (decision !== 'edit') { this.renderSession(flow.decideSuggestion(this._session, id, { decision, note: decision === 'reject' ? '人工否决，保留当前稿' : '人工采纳建议' })); this.setData({ savedAt: '' }); return }
    wx.showModal({ title: '编辑后采纳', editable: true, content: suggestion.replacement || '', placeholderText: '输入替换文字', confirmText: '应用修改', success: result => {
      if (result.confirm) { this.renderSession(flow.decideSuggestion(this._session, id, { decision: 'edit', replacement: result.content || '', note: '人工编辑后采纳' })); this.setData({ savedAt: '' }) }
    } })
  },
  editPlatform(event) {
    if (this.data.busy || this.data.chatBusy || !this._session) return
    this.commitDraft()
    const key = event.currentTarget.dataset.key
    wx.showModal({ title: '编辑' + PLATFORM_NAMES[key] + '稿', editable: true, content: this._session.platforms && this._session.platforms[key] || '', placeholderText: '修改后需复检并核验', confirmText: '保存修改', success: result => {
      if (result.confirm) { this.renderSession(flow.editPlatform(this._session, key, result.content || '')); this.setData({ savedAt: '' }) }
    } })
  },
  copyPlatform(event) { this.commitDraft(); const item = this.data.platforms.find(platform => platform.key === event.currentTarget.dataset.key); if (item && item.text) wx.setClipboardData({ data: item.text }) },
  confirmSession() {
    if (!this._session || this.data.chatBusy || this.data.busy) return
    this.commitDraft()
    wx.showModal({ title: '记录人工确认', content: '请确认已核对当前稿、素材覆盖范围、事实依据及所有待办。此操作仅记录本轮人工审阅结论，后续修改将使确认失效。', confirmText: '确认完成', success: result => {
      if (result.confirm) { this.renderSession(flow.confirmSession(this._session)); this.setData({ savedAt: '' }) }
    } })
  },
  saveCase() {
    if (!this._session || this.data.chatBusy || this.data.busy) return
    this.commitDraft()
    try {
      cases.save(this._session); this.setData({ savedAt: '已保存到本机 · ' + dateText(Date.now()) }); wx.showToast({ title: '已保存案例', icon: 'success' })
      const sync = cloudCaseSync()
      if (sync) sync.push(this._session).then(() => this.setData({ savedAt: '已保存到本机并同步云端 · ' + dateText(Date.now()) })).catch(() => this.setData({ savedAt: '已保存到本机（云端待同步） · ' + dateText(Date.now()) }))
    }
    catch (error) { this.setData({ errorMsg: error.message || '保存失败，请清理设备空间后重试' }) }
  },
  exportReport(event) { return this.deliverReport(event.currentTarget.dataset.format || 'docx', false) },
  copyReport() { return this.deliverReport('summary', true) },
  async deliverReport(format, copyOnly) {
    if (!this._session || this.data.chatBusy || this.data.busy || this.data.exporting) return
    const requestId = this._requestId
    this.setData({ exporting: true, exportFormat: copyOnly ? 'copy' : format, exportMsg: copyOnly ? '正在复制报告摘要…' : '正在准备报告，请完成弹出的预览、保存或分享操作…', exportFailed: false })
    try {
      this.commitDraft()
      const result = await (copyOnly ? copyReportText(this._session, format) : exportReport(this._session, format))
      if (requestId !== this._requestId) return
      this.setData({ exportMsg: result.message })
      const titles = { opened: 'Word 预览已打开', copied: '内容已复制', saved: '报告已保存', shared: '报告已分享', cancelled: '已取消导出', ready: '请查看导出提示' }
      wx.showToast({ title: titles[result.status] || '请查看导出提示', icon: 'none' })
    } catch (error) {
      if (requestId !== this._requestId) return
      this.setData({ exportMsg: error.message || '报告导出失败，请保存案例后重试', exportFailed: true })
      wx.showToast({ title: '导出未完成，请查看提示', icon: 'none' })
    } finally { if (requestId === this._requestId) this.setData({ exporting: false, exportFormat: '' }) }
  },
  toggleHistory() { this.setData({ showHistory: !this.data.showHistory }) },
  toggleChat() { this.setData({ showChat: !this.data.showChat }) },
  onChatInput(event) { this.setData({ chatQuestion: (event.detail.value || '').slice(0, chatState.MAX_QUESTION), chatError: '' }) },
  useChatPrompt(event) {
    if (this.data.busy || this.data.chatBusy) return
    const question = this.data.chatPrompts[Number(event.currentTarget.dataset.index)]
    if (question) this.setData({ chatQuestion: question, showChat: true, chatError: '' })
  },
  async sendChat() {
    if (this.data.busy || this.data.chatBusy || !this._session) return
    this.commitDraft()
    let input
    try { input = chatState.makeInput(this._session, this.data.chatQuestion) }
    catch (error) { this.setData({ chatError: error.message }); return }
    const requestId = this._requestId
    const sessionId = this._session.id
    this.setData({ chatBusy: true, chatError: '', showChat: true })
    try {
      const reply = await ai.chat(input)
      if (requestId !== this._requestId || !this._session || this._session.id !== sessionId) return
      this.renderSession(chatState.recordReply(this._session, input, reply))
      this.setData({ chatQuestion: '', savedAt: '' })
    } catch (error) {
      if (requestId !== this._requestId || !this._session || this._session.id !== sessionId) return
      const message = error.message || '对话暂未完成，当前稿和人工待办未改变。'
      this._session.events.push({ id: 'event-' + (this._session.events.length + 1), at: new Date().toISOString(), type: 'chat_failed', revision: this._session.revision, detail: { question: input.question, code: error.code || 'CHAT_FAILED', message } })
      this.renderSession(this._session); this.setData({ chatError: message, savedAt: '' })
    } finally { if (requestId === this._requestId && this._session && this._session.id === sessionId) this.setData({ chatBusy: false }) }
  },
  applyChatDraft(event) {
    if (this.data.busy || this.data.chatBusy || !this._session) return
    this.commitDraft()
    const id = event.currentTarget.dataset.id
    const item = chatState.entries(this._session).find(entry => entry.id === id)
    if (!chatState.canApply(this._session, item)) { this.setData({ chatError: '当前稿已变化或这条建议已应用，请重新提问后核验。' }); return }
    const sessionId = this._session.id; const basisText = this._session.draftText
    wx.showModal({ title: '应用这份对话改稿？', content: '请先核对建议全文。应用后旧确认会失效，仍需规则复检和事实核验；原媒体不会改变。', confirmText: '应用改稿', success: result => {
      if (!result.confirm || !this._session || this._session.id !== sessionId) return
      this.commitDraft()
      const current = chatState.entries(this._session).find(entry => entry.id === id)
      if (this._session.draftText !== basisText || !chatState.canApply(this._session, current)) { this.setData({ chatError: '当前版本已变化，未应用旧建议。' }); return }
      const next = flow.editDraft(this._session, current.proposedDraft)
      const at = new Date().toISOString(); const reviewer = getConfig().reviewer || '本机审核人（未命名）'
      chatState.entries(next).find(entry => entry.id === id).appliedAt = at
      next.confirmed = false
      next.manualTasks.push({ id: 'task-chat-facts-' + id + '-v' + next.revision, reasonCode: 'CHAT_DRAFT_FACT_REVIEW', title: '核对对话改稿中的事实', reason: '对话建议可能包含用户补充但未经独立核验的信息。', action: '逐句对照原件与事实依据，核实价格、身份、资质和活动条件。', status: 'pending', source: 'chat', revision: next.revision, decision: '', note: '', reviewer: '' })
      next.events.push({ id: 'event-' + (next.events.length + 1), at, type: 'chat_draft_applied', revision: next.revision, detail: { chatId: id, reviewer, basisRevision: item.basisRevision } })
      this.renderSession(next); this.setData({ savedAt: '', chatError: '' })
    } })
  },
  toggleCoverageTasks() { this.setData({ showCoverageTasks: !this.data.showCoverageTasks }) },
  toggleResolvedTasks() { this.setData({ showResolvedTasks: !this.data.showResolvedTasks }) },
  toggleSource() { this.setData({ showSource: !this.data.showSource }) },
  toggleCoverage() { this.setData({ showCoverage: !this.data.showCoverage }) },
  toggleAnnotations() { this.setData({ showAnnotations: !this.data.showAnnotations }) },
  selectPlatform(event) { const key = event.currentTarget.dataset.key; if (PLATFORM_NAMES[key]) this.setData({ selectedPlatform: key }) },
  reset() {
    if (this.data.busy || this.data.chatBusy) return
    wx.showModal({ title: '开始新的审核', content: '当前未保存的内容将清空。已保存的案例不受影响。', confirmText: '清空当前', success: result => {
      if (!result.confirm) return
      this.clearCurrentReview({ modality: 'text' })
    } })
  },
  onShareAppMessage() { return { title: '言合 · 多模态营销内容审核助手', path: '/pages/check/index' } }
})
