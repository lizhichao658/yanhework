// Cloud case sync. The local wx.storage copy remains the offline cache; this
// module only mirrors saves/deletes and pulls newer records on page show.
// Every call is best-effort: a failed sync must never block local work.

const local = require('./case-store')

function failure(message) {
  const error = new Error(message)
  error.code = 'CASE_SYNC_FAILED'
  return error
}

function createCaseSync(options = {}) {
  const store = options.store || local
  const call = options.call
  if (typeof call !== 'function') throw new Error('案例同步需要云端调用函数')

  async function invoke(action, data) {
    const response = await call(action, data)
    if (!response || response.ok !== true) throw failure((response && response.error && response.error.message) || '云端案例库暂不可用')
    return response
  }

  async function pull() {
    const list = await invoke('cases.list', { limit: store.MAX_CASES })
    const known = new Map(store.list().map(item => [item.id, item]))
    const newer = (list.cases || []).filter(item => {
      const current = known.get(item.caseId)
      return !current || (item.updatedAt || 0) > (current.updatedAt || 0)
    })
    const sessions = []
    for (const item of newer) {
      const got = await invoke('cases.get', { caseId: item.caseId })
      if (got.session) sessions.push(got.session)
    }
    if (sessions.length) store.merge(sessions)
    return { pulled: sessions.length, total: (list.cases || []).length }
  }

  async function push(session) {
    const response = await invoke('cases.save', { session: store.cleanSession(session) })
    return response.case
  }

  async function remove(caseId) {
    const response = await invoke('cases.delete', { caseId })
    return response.deleted === true
  }

  return { pull, push, remove }
}

module.exports = { createCaseSync }
