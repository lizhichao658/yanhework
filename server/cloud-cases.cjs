'use strict'

// Cloud case library: the local wx.storage copy stays as an offline cache, this
// repository is the multi-device source of truth. Documents are keyed by
// owner + caseId so two users can never see or overwrite each other's records.

const COLLECTION = 'yanhe_cases'
const SCHEMA_VERSION = 1
const MAX_CASES = 50
const MAX_SESSION_CHARS = 200 * 1024
const CASE_ID = /^[A-Za-z0-9_-]{6,64}$/

function fail(code, message) {
  return Object.assign(new Error(message), { code })
}

function object(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function cleanSession(session) {
  return JSON.parse(JSON.stringify(session, (key, value) => (key === 'data' || key === 'base64' ? undefined : value)))
}

function validSession(session) {
  if (!object(session)) return false
  if (typeof session.id !== 'string' || !CASE_ID.test(session.id)) return false
  if (typeof session.draftText !== 'string' || typeof session.originalText !== 'string') return false
  if (!['text', 'image', 'audio', 'video'].includes(session.modality)) return false
  if (!object(session.provider) || !object(session.asset) || !object(session.platforms)) return false
  if (!Number.isInteger(session.revision) || session.revision < 1) return false
  if (!['xhs', 'douyin', 'wechat'].every(key => typeof session.platforms[key] === 'string')) return false
  if (!['manualTasks', 'findings', 'suggestions', 'events'].every(key => Array.isArray(session[key]))) return false
  return true
}

function caseKey(owner, caseId) {
  return owner + '__' + caseId
}

function summary(doc) {
  return {
    caseId: doc.caseId,
    title: doc.title,
    scene: doc.scene,
    modality: doc.modality,
    revision: doc.revision,
    pendingCount: doc.pendingCount,
    findingCount: doc.findingCount,
    updatedAt: doc.updatedAt,
    createdAt: doc.createdAt
  }
}

function createCaseRepo({ db, now = Date.now, maxCases = MAX_CASES }) {
  if (!db || typeof db.get !== 'function' || typeof db.find !== 'function' || typeof db.transaction !== 'function') {
    throw new Error('案例库需要数据库适配器（get/find/transaction）')
  }

  async function list(owner, options = {}) {
    const limit = Math.min(Math.max(Number(options.limit) || 30, 1), maxCases)
    const docs = await db.find(COLLECTION, { owner }, maxCases * 4)
    return docs
      .filter(doc => doc && doc.owner === owner && !doc.deletedAt && doc.caseId)
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .slice(0, limit)
      .map(summary)
  }

  async function get(owner, caseId) {
    if (typeof caseId !== 'string' || !CASE_ID.test(caseId)) throw fail('INVALID_REQUEST', '案例编号无效。')
    const doc = await db.get(COLLECTION, caseKey(owner, caseId))
    if (!doc || doc.owner !== owner || doc.deletedAt) return null
    return cleanSession(doc.session)
  }

  async function save(owner, session) {
    if (!validSession(session)) throw fail('INVALID_REQUEST', '案例结构不完整，未保存到云端。')
    const payload = cleanSession(session)
    if (JSON.stringify(payload).length > MAX_SESSION_CHARS) throw fail('CASE_TOO_LARGE', '案例内容过大，请导出后删除本机媒体再保存。')
    const key = caseKey(owner, session.id)
    return db.transaction(async tx => {
      const existing = await tx.get(COLLECTION, key)
      if (existing && existing.owner !== owner) throw fail('CASE_LIMIT', '案例编号冲突，请重试。')
      if (!existing) {
        const docs = await db.find(COLLECTION, { owner }, maxCases * 4)
        const count = docs.filter(doc => doc && doc.owner === owner && !doc.deletedAt).length
        if (count >= maxCases) throw fail('CASE_LIMIT', '云端案例已达 ' + maxCases + ' 条，请先删除旧案例。')
      }
      const stamp = now()
      const doc = {
        schemaVersion: SCHEMA_VERSION,
        owner,
        caseId: session.id,
        title: String(session.title || '未命名案例').slice(0, 80),
        scene: ['laozihao', 'feiyi', 'other'].includes(session.scene) ? session.scene : 'other',
        modality: session.modality,
        revision: session.revision,
        pendingCount: Array.isArray(session.manualTasks) ? session.manualTasks.filter(task => task.status === 'pending').length : 0,
        findingCount: Array.isArray(session.findings) ? session.findings.length : 0,
        createdAt: existing && existing.createdAt ? existing.createdAt : stamp,
        updatedAt: stamp,
        deletedAt: null,
        session: payload
      }
      await tx.set(COLLECTION, key, doc)
      return summary(doc)
    })
  }

  async function remove(owner, caseId) {
    if (typeof caseId !== 'string' || !CASE_ID.test(caseId)) throw fail('INVALID_REQUEST', '案例编号无效。')
    const key = caseKey(owner, caseId)
    return db.transaction(async tx => {
      const existing = await tx.get(COLLECTION, key)
      if (!existing || existing.owner !== owner) return false
      await tx.set(COLLECTION, key, Object.assign({}, existing, { deletedAt: now(), updatedAt: now() }))
      return true
    })
  }

  return { list, get, save, remove, maxCases }
}

module.exports = { createCaseRepo, validSession, cleanSession, COLLECTION, MAX_CASES }
