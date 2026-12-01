import { describe, it, expect } from 'vitest'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { createCaseRepo } = require('../server/cloud-cases.cjs')

function database() {
  let tables = new Map(); let tail = Promise.resolve()
  const get = (map, c, id) => structuredClone(map.get(c)?.get(id) || null)
  return {
    get: async (c, id) => get(tables, c, id),
    find: async (c, query, limit) => [...(tables.get(c)?.values() || [])].filter(v => Object.entries(query).every(([k, x]) => v[k] === x)).sort((a, b) => a.createdAt - b.createdAt).slice(0, limit).map(v => structuredClone(v)),
    transaction(fn) {
      const operation = tail.then(async () => {
        const copy = structuredClone(tables)
        const result = await fn({ get: async (c, id) => get(copy, c, id), set: async (c, id, value) => { if (!copy.has(c)) copy.set(c, new Map()); copy.get(c).set(id, structuredClone(value)) } })
        tables = copy; return result
      })
      tail = operation.catch(() => {}); return operation
    }
  }
}

let seq = 0
function session(patch = {}) {
  seq += 1
  return {
    id: 'review-2026120100000' + seq + '-abc' + seq,
    title: '案例 ' + seq,
    scene: 'feiyi',
    modality: 'text',
    revision: 3,
    originalText: '原始文案',
    draftText: '当前文案',
    provider: { status: 'completed', model: 'doubao-seed-2-1-lite-260915', lawContext: null },
    asset: { type: 'text' },
    platforms: { xhs: '小红书稿', douyin: '抖音稿', wechat: '微信稿' },
    manualTasks: [{ id: 'task-1', status: 'pending' }, { id: 'task-2', status: 'resolved' }],
    findings: [{ id: 'AI-F1' }],
    suggestions: [],
    events: [],
    ...patch
  }
}

describe('cloud case repository', () => {
  it('saves a case and lists a summary without the full session', async () => {
    const repo = createCaseRepo({ db: database(), now: () => 1000 })
    const saved = await repo.save('owner_A', session({ id: 'review-202612010000001-aaaaaa' }))
    expect(saved).toMatchObject({ caseId: 'review-202612010000001-aaaaaa', title: '案例 ' + seq, pendingCount: 1, findingCount: 1 })
    const list = await repo.list('owner_A')
    expect(list).toHaveLength(1)
    expect(list[0].session).toBeUndefined()
    expect((await repo.get('owner_A', saved.caseId)).platforms.xhs).toBe('小红书稿')
  })

  it('isolates owners and returns null for another owner', async () => {
    const repo = createCaseRepo({ db: database(), now: () => 1000 })
    const saved = await repo.save('owner_A', session())
    expect(await repo.list('owner_B')).toEqual([])
    expect(await repo.get('owner_B', saved.caseId)).toBeNull()
  })

  it('upserts by caseId, keeps createdAt and trims base64/data fields', async () => {
    let at = 1000
    const repo = createCaseRepo({ db: database(), now: () => at })
    const first = await repo.save('owner_A', session({ id: 'review-202612010000009-bbbbbb', asset: { type: 'image', data: 'AAAA', base64: 'BBBB', cloudPath: 'x' } }))
    at = 2000
    const second = await repo.save('owner_A', session({ id: 'review-202612010000009-bbbbbb', draftText: '改后', asset: { type: 'image', data: 'AAAA', cloudPath: 'x' } }))
    expect(second.createdAt).toBe(first.createdAt)
    expect(second.updatedAt).toBe(2000)
    const list = await repo.list('owner_A')
    expect(list).toHaveLength(1)
    expect(list[0].revision).toBe(3)
    const full = await repo.get('owner_A', 'review-202612010000009-bbbbbb')
    expect(full.asset.data).toBeUndefined()
    expect(full.asset.base64).toBeUndefined()
  })

  it('soft deletes a case and hides it from list/get', async () => {
    const repo = createCaseRepo({ db: database(), now: () => 1000 })
    const saved = await repo.save('owner_A', session())
    expect(await repo.remove('owner_A', saved.caseId)).toBe(true)
    expect(await repo.list('owner_A')).toEqual([])
    expect(await repo.get('owner_A', saved.caseId)).toBeNull()
    expect(await repo.remove('owner_A', saved.caseId)).toBe(true)
  })

  it('rejects invalid sessions, invalid ids and oversized payloads', async () => {
    const repo = createCaseRepo({ db: database() })
    await expect(repo.save('owner_A', { id: 'x' })).rejects.toMatchObject({ code: 'INVALID_REQUEST' })
    await expect(repo.get('owner_A', 'bad id!')).rejects.toMatchObject({ code: 'INVALID_REQUEST' })
    const huge = session({ id: 'review-202612010000010-cccccc', originalText: 'x'.repeat(210 * 1024) })
    await expect(repo.save('owner_A', huge)).rejects.toMatchObject({ code: 'CASE_TOO_LARGE' })
  })

  it('caps each owner at 50 live cases', async () => {
    let at = 1000
    const repo = createCaseRepo({ db: database(), now: () => at })
    for (let i = 0; i < 50; i += 1) {
      at += 1
      await repo.save('owner_A', session({ id: 'review-20261201' + String(i).padStart(6, '0') + '-dddddd', title: 'c' + i }))
    }
    at += 1
    await expect(repo.save('owner_A', session({ id: 'review-202612019999999-eeeeee' }))).rejects.toMatchObject({ code: 'CASE_LIMIT' })
    expect(await repo.list('owner_A', { limit: 100 })).toHaveLength(50)
    expect(await repo.list('owner_A', { limit: 5 })).toHaveLength(5)
  })

  it('sorts the list by updatedAt descending', async () => {
    let at = 1000
    const repo = createCaseRepo({ db: database(), now: () => at })
    await repo.save('owner_A', session({ id: 'review-202612010000011-ffffff', title: 'old' }))
    at = 5000
    await repo.save('owner_A', session({ id: 'review-202612010000012-gggggg', title: 'new' }))
    const list = await repo.list('owner_A')
    expect(list[0].title).toBe('new')
    expect(list[1].title).toBe('old')
  })
})
