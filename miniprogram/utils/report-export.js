const workflow = require('./review-workflow')
const { buildSummary } = require('./report-content')
const { createWordDocument } = require('./word-document')

const FILE_TIMEOUT = 8000
const DELIVERY_TIMEOUT = 60000

// Some clients expose an API stub without supporting the operation. Always
// settle, including synchronous exceptions and clients that never call back.
function invoke(callback, timeout) {
  return new Promise((resolve, reject) => {
    let done = false
    const finish = (handler, value) => { if (done) return; done = true; clearTimeout(timer); handler(value) }
    const timer = setTimeout(() => {
      const error = new Error('文件接口未响应')
      error.code = 'EXPORT_TIMEOUT'
      finish(reject, error)
    }, timeout)
    try { callback({ success: value => finish(resolve, value), fail: error => finish(reject, error || {}) }) }
    catch (error) { finish(reject, error) }
  })
}

function platform() {
  try { const info = wx.getDeviceInfo && wx.getDeviceInfo(); if (info && info.platform) return info.platform.toLowerCase() } catch (error) { /* Older base library. */ }
  try { const info = wx.getSystemInfoSync && wx.getSystemInfoSync(); return info && String(info.platform || '').toLowerCase() || '' } catch (error) { return '' }
}

function supports(name) {
  if (typeof wx[name] !== 'function') return false
  try { return typeof wx.canIUse !== 'function' || wx.canIUse(name) !== false } catch (error) { return true }
}

function buildReport(session, format) {
  const extension = !format || format === 'docx' ? 'docx' : format === 'json' ? 'json' : format === 'summary' ? 'txt' : 'md'
  let content; let textContent
  try {
    if (extension === 'docx' || extension === 'txt') {
      const summary = buildSummary(session)
      textContent = summary.text
      content = extension === 'docx' ? createWordDocument(summary) : textContent
    } else {
      content = extension === 'json' ? workflow.toJSON(session) : workflow.toMarkdown(session)
      if (typeof content !== 'string') content = JSON.stringify(content, null, 2)
      textContent = content
    }
    if (!content) throw new Error('empty report')
  } catch (error) { throw new Error('报告内容生成失败，请先保存案例后重试') }
  const id = String(session.id || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60)
  return { content, textContent, extension, fileName: 'yanhe-' + id + '.' + extension }
}

async function copyContent(report, reason, path) {
  try { await invoke(callbacks => wx.setClipboardData(Object.assign({ data: report.textContent }, callbacks)), FILE_TIMEOUT) }
  catch (error) { throw new Error('报告未能复制，请检查剪贴板权限后点击“' + (report.extension === 'docx' || report.extension === 'txt' ? '复制摘要' : '复制报告') + '”重试，或先保存案例') }
  if (report.extension === 'docx' || report.extension === 'txt') {
    const prefix = report.extension === 'txt' ? '已复制精简报告。' : reason === 'write_failed' ? 'Word 文件未能写入，已复制文字摘要。' : reason === 'devtools' ? '当前开发者工具无法打开 Word，已复制文字摘要。' : 'Word 文件尚未完成保存或分享，已复制文字摘要。'
    return { status: 'copied', copied: true, wordUnavailable: report.extension === 'docx', fileName: report.fileName, path: path || '', message: prefix + (report.extension === 'docx' ? '可在手机预览或电脑微信中重新导出，也可将摘要粘贴到 Word 后另存为文档。' : '可粘贴到 Word 中使用；完整留痕可导出 JSON。') }
  }
  const prefix = reason === 'devtools' ? '开发者工具中已复制报告。' : reason === 'write_failed' ? '文件未能写入，已复制完整报告。' : reason === 'delivery_failed' ? '文件分享或保存未完成，已复制完整报告。' : reason === 'unsupported' ? '当前微信不支持文件导出，已复制完整报告。' : '已复制完整报告。'
  return { status: 'copied', copied: true, fileName: report.fileName, path: path || '', message: prefix + '请粘贴到文本编辑器，另存为 ' + report.fileName + '（UTF-8）。' }
}

async function copyReport(session, format) {
  return copyContent(buildReport(session, !format || format === 'docx' ? 'summary' : format))
}

function deliverFile(report, path, method) {
  const options = { filePath: path }
  if (method === 'shareFileMessage') options.fileName = report.fileName
  if (method === 'openDocument') { options.fileType = 'docx'; options.showMenu = true }
  return invoke(callbacks => wx[method](Object.assign(options, callbacks)), method === 'openDocument' ? FILE_TIMEOUT : DELIVERY_TIMEOUT)
}

function deliveryResult(report, path, method) {
  const status = method === 'openDocument' ? 'opened' : method === 'saveFileToDisk' ? 'saved' : 'shared'
  const message = status === 'opened' ? 'Word 预览已打开，可通过文档菜单保存或转发。' : status === 'saved' ? '报告已保存到你选择的电脑位置：' + report.fileName : '报告文件已分享：' + report.fileName
  return { status, fileName: report.fileName, path, message }
}

async function exportReport(session, format) {
  const report = buildReport(session, format)
  const client = platform()
  const isWord = report.extension === 'docx'
  // Text reports can be copied in DevTools; a DOCX must stay binary and be
  // opened as a document, never represented as text with a .docx extension.
  if (client === 'devtools' && !isWord) return copyContent(report, 'devtools')
  const method = client === 'devtools' ? (supports('openDocument') ? 'openDocument' : '')
    : (client === 'windows' || client === 'mac') && supports('saveFileToDisk') ? 'saveFileToDisk'
      : supports('shareFileMessage') ? 'shareFileMessage' : isWord && supports('openDocument') ? 'openDocument' : ''
  if (!method) return copyContent(report, client === 'devtools' ? 'devtools' : 'unsupported')
  let path
  try {
    if (!wx.env || !wx.env.USER_DATA_PATH) throw new Error('file path unavailable')
    path = wx.env.USER_DATA_PATH + '/' + report.fileName
    const options = { filePath: path, data: report.content }
    if (!isWord) options.encoding = 'utf8'
    await invoke(callbacks => wx.getFileSystemManager().writeFile(Object.assign(options, callbacks)), FILE_TIMEOUT)
  } catch (error) { return copyContent(report, 'write_failed') }
  try {
    await deliverFile(report, path, method)
    return deliveryResult(report, path, method)
  } catch (error) {
    if (/cancel|取消/i.test(error && (error.errMsg || error.message) || '')) return { status: 'cancelled', fileName: report.fileName, path, message: '已取消操作，尚未完成文件导出。可重新导出，或点击“' + (isWord ? '复制摘要' : '复制报告') + '”。' }
    // Do not change the clipboard while a user may still be choosing a recipient.
    if (error && error.code === 'EXPORT_TIMEOUT' && method !== 'openDocument') return { status: 'ready', fileName: report.fileName, path, message: '报告已生成，但未收到分享或保存结果。若未完成，请重新导出或点击“' + (isWord ? '复制摘要' : '复制报告') + '”。' }
    if (isWord && method !== 'openDocument' && supports('openDocument')) {
      try { await deliverFile(report, path, 'openDocument'); return deliveryResult(report, path, 'openDocument') }
      catch (previewError) {
        if (/cancel|取消/i.test(previewError && (previewError.errMsg || previewError.message) || '')) return { status: 'cancelled', fileName: report.fileName, path, message: '已取消 Word 预览，可重新导出或点击“复制摘要”。' }
      }
    }
    return copyContent(report, client === 'devtools' ? 'devtools' : 'delivery_failed', path)
  }
}

module.exports = { exportReport, copyReport }
