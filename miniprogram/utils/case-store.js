const KEY = 'yanhe.cases.v2'
const OPEN_KEY = 'yanhe.case.open.v2'
const MAX_CASES = 30
let warning = ''
function cleanSession(session) { return JSON.parse(JSON.stringify(session, (key, value) => key === 'data' || key === 'base64' ? undefined : value)) }
function object(value) { return value && typeof value === 'object' && !Array.isArray(value) }
function validSession(value) {
  if (!object(value) || typeof value.id !== 'string' || !value.id || typeof value.draftText !== 'string' || typeof value.originalText !== 'string') return false
  if (!['text', 'image', 'audio', 'video'].includes(value.modality) || !object(value.provider) || !object(value.asset) || !object(value.platforms)) return false
  if (!Number.isInteger(value.revision) || value.revision < 1) return false
  if (!['xhs', 'douyin', 'wechat'].every(key => typeof value.platforms[key] === 'string')) return false
  if (!['manualTasks', 'findings', 'suggestions', 'events'].every(key => Array.isArray(value[key]) && value[key].every(object))) return false
  if (!value.manualTasks.every(task => typeof task.id === 'string' && ['pending', 'resolved', 'superseded'].includes(task.status))) return false
  if (value.conversation !== undefined && (!Array.isArray(value.conversation) || value.conversation.length > 10 || !value.conversation.every(item => object(item) && typeof item.id === 'string' && item.status === 'completed' && typeof item.question === 'string' && item.question.length <= 300 && typeof item.answer === 'string' && item.answer.length <= 2400 && typeof item.proposedDraft === 'string' && item.proposedDraft.length <= 3000 && typeof item.basisText === 'string' && Number.isInteger(item.basisRevision)))) return false
  return true
}
function read() {
  try {
    const data = wx.getStorageSync(KEY)
    if (data === '' || data === undefined || data === null) return { items: [], warning: '' }
    if (!Array.isArray(data)) return { items: [], warning: '本机案例数据格式损坏，已忽略；如有导出的报告，请保留用于恢复。' }
    const items = data.filter(validSession)
    return { items, warning: items.length === data.length ? '' : '已忽略 ' + (data.length - items.length) + ' 条结构损坏的本机案例，其余记录仍可使用。' }
  } catch (error) { return { items: [], error: true, warning: '无法读取本机存储，请检查设备空间与微信存储状态后重试。' } }
}
function list() { const result = read(); warning = result.warning; return result.items }
function takeWarning() { const value = warning; warning = ''; return value }
function save(session) {
  if (!validSession(session)) throw new Error('当前案例结构不完整，未能保存。请导出可用信息后重新审核。')
  const result = read()
  if (result.error) throw new Error(result.warning)
  const items = result.items.filter(item => item.id !== session.id)
  items.unshift(cleanSession(session))
  if (items.length > MAX_CASES) throw new Error('最多保存 30 条案例，请先在案例页删除不再需要的记录')
  wx.setStorageSync(KEY, items)
  return items
}
function remove(id) {
  const result = read()
  if (result.error) throw new Error(result.warning)
  wx.setStorageSync(KEY, result.items.filter(item => item.id !== id))
}
// Merge cloud summaries back into the local cache. Newer updatedAt wins; the
// local list stays the offline source for the check page.
function merge(sessions) {
  if (!Array.isArray(sessions)) return list()
  const map = new Map()
  for (const item of read().items) map.set(item.id, item)
  for (const item of sessions) {
    if (!validSession(item)) continue
    const current = map.get(item.id)
    if (!current || (item.updatedAt || 0) >= (current.updatedAt || 0)) map.set(item.id, cleanSession(item))
  }
  const items = Array.from(map.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, MAX_CASES)
  wx.setStorageSync(KEY, items)
  return items
}
function open(id) { wx.setStorageSync(OPEN_KEY, id) }
function consumeOpen() {
  try {
    const id = wx.getStorageSync(OPEN_KEY)
    wx.removeStorageSync(OPEN_KEY)
    if (!id) return null
    const session = list().find(item => item.id === id) || null
    if (!session) warning = '该案例已删除或记录损坏，未能打开。请在案例页查看可用记录。'
    return session
  } catch (error) { warning = '无法打开本机案例，请检查存储状态后重试。'; return null }
}
module.exports = { list, save, remove, open, consumeOpen, cleanSession, merge, MAX_CASES, takeWarning }
