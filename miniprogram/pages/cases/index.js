const store = require('../../utils/case-store')
const { createCaseSync } = require('../../utils/case-sync')
const { deriveStatus } = require('../../utils/review-workflow')
const { exportReport, copyReport: copyReportText } = require('../../utils/report-export')
const { createInkMotion, initialInkMotionData } = require('../../utils/ink-motion')
const TYPES = { text: '文字', image: '图片', audio: '音频', video: '视频' }
const SCENES = { laozihao: '老字号', feiyi: '非遗', other: '地方商家' }
function cloudSync() {
  if (typeof wx === 'undefined' || !wx.cloud || typeof wx.cloud.callFunction !== 'function') return null
  return createCaseSync({
    call: (action, data) => new Promise((resolve, reject) => {
      wx.cloud.callFunction({ name: 'yanheGateway', data: Object.assign({ action }, data), success: response => resolve(response.result), fail: reject })
    })
  })
}
Page({
  data: { ...initialInkMotionData(), items: [], count: 0, maxCases: store.MAX_CASES, errorMsg: '', cloudMsg: '', exportingId: '', exportCaseId: '', exportMsg: '', exportFailed: false },
  onLoad() { this._ink = createInkMotion(this); this._ink.init() },
  onShow() { if (this._ink) this._ink.onShow(); this.refresh(); this.pullCloud() },
  onHide() { if (this._ink) this._ink.onHide() },
  onUnload() { if (this._ink) this._ink.dispose() },
  onPageScroll(event) { if (this._ink) this._ink.onScroll(event) },
  refresh() {
    try {
      const sessions = store.list()
      const storageWarning = store.takeWarning()
      this.setData({ items: sessions.map(session => {
        const status = deriveStatus(session)
        return { id: session.id, title: (session.originalText || session.asset && session.asset.name || '未命名素材').slice(0, 60), type: TYPES[session.modality] || '素材', scene: SCENES[session.scene] || '地方商家', date: new Date(session.updatedAt).toLocaleString(), label: status.label, pendingCount: status.pendingCount, model: session.provider && session.provider.model || 'AI 未运行', revision: session.revision }
      }), count: sessions.length, errorMsg: storageWarning })
    } catch (error) { this.setData({ errorMsg: '无法读取本机案例，请检查小程序存储状态' }) }
  },
  goCheck() { wx.switchTab({ url: '/pages/check/index' }) },
  async pullCloud() {
    const sync = cloudSync()
    if (!sync) { this.setData({ cloudMsg: '未启用云开发，仅显示本机案例' }); return }
    try {
      const result = await sync.pull()
      this.refresh()
      this.setData({ cloudMsg: result.pulled ? '已从云端同步 ' + result.pulled + ' 条案例' : '云端案例已是最新' })
    } catch (error) { this.setData({ cloudMsg: '云端案例暂不可用，当前显示本机缓存' }) }
  },
  openCase(event) {
    const id = event.currentTarget.dataset.id
    wx.showModal({ title: '打开本地案例', content: '将替换审核页当前未保存的内容。媒体临时路径可能失效，历史记录可以继续查看。', confirmText: '打开案例', success: result => {
      if (result.confirm) { store.open(id); wx.switchTab({ url: '/pages/check/index' }) }
    } })
  },
  deleteCase(event) {
    const id = event.currentTarget.dataset.id
    wx.showModal({ title: '删除这条本地案例', content: '将删除本机的案例记录。已导出的报告不会删除。', confirmText: '删除', confirmColor: '#a56b4f', success: result => {
      if (result.confirm) { try { store.remove(id); this.refresh(); const sync = cloudSync(); if (sync) sync.remove(id).catch(() => this.setData({ cloudMsg: '本机已删除，云端删除未完成，请稍后重试' })) } catch (error) { this.setData({ errorMsg: '删除失败，请稍后重试' }) } }
    } })
  },
  exportCase(event) { return this.deliverCase(event, false) },
  copyCase(event) { return this.deliverCase(event, true) },
  async deliverCase(event, copyOnly) {
    if (this.data.exportingId) return
    const id = event.currentTarget.dataset.id
    this.setData({ exportingId: id, exportCaseId: id, exportMsg: copyOnly ? '正在复制报告摘要…' : '正在准备 Word，请完成弹出的预览、保存或分享操作…', exportFailed: false })
    try {
      const session = store.list().find(item => item.id === id)
      const warning = store.takeWarning()
      if (!session) { const message = warning || '未找到这条案例，请刷新列表后重试'; this.setData({ errorMsg: message }); throw new Error(message) }
      const result = await (copyOnly ? copyReportText(session, 'summary') : exportReport(session, 'docx'))
      this.setData({ exportMsg: result.message })
      const titles = { opened: 'Word 预览已打开', copied: '内容已复制', saved: '报告已保存', shared: '报告已分享', cancelled: '已取消导出', ready: '请查看导出提示' }
      wx.showToast({ title: titles[result.status] || '请查看导出提示', icon: 'none' })
    } catch (error) {
      this.setData({ exportMsg: error.message || '导出失败，请稍后重试', exportFailed: true })
      wx.showToast({ title: '导出未完成，请查看提示', icon: 'none' })
    } finally { this.setData({ exportingId: '' }) }
  },
  onShareAppMessage() { return { title: '言合 · 本地审查案例', path: '/pages/cases/index' } }
})
