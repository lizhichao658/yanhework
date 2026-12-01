import { describe, it, expect } from 'vitest'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { createCaseSync } = require('../miniprogram/utils/case-sync')

function fakeStore(initial = []) {
  const items = new Map(initial.map(item => [item.id, item]))
  return {
    MAX_CASES: 30,
    list: () => Array.from(items.values()),
    merge: list => { for (const item of list) items.set(item.id, item) },
    cleanSession: value => JSON.parse(JSON.stringify(value, (key, v) => (key === 'data' ? undefined : v)))
  }
}

describe('cloud case sync', () => {
  it('pulls only newer records and merges the full sessions', async () => {
    const local = fakeStore([{ id: 'a', updatedAt: 10 }, { id: 'b', updatedAt: 20 }])
    const calls = []
    const sync = createCaseSync({
      store: local,
      call: async (action, data) => {
        calls.push([action, data])
        if (action === 'cases.list') return { ok: true, cases: [{ caseId: 'a', updatedAt: 10 }, { caseId: 'b', updatedAt: 30 }] }
        return { ok: true, session: { id: 'b', updatedAt: 30, draftText: 'new' } }
      }
    })
    const result = await sync.pull()
    expect(result).toEqual({ pulled: 1, total: 2 })
    expect(calls.filter(([action]) => action === 'cases.get')).toHaveLength(1)
    expect(local.list().find(item => item.id === 'b').draftText).toBe('new')
  })

  it('does not fetch details when the cloud has nothing newer', async () => {
    const local = fakeStore([{ id: 'a', updatedAt: 10 }])
    let gets = 0
    const sync = createCaseSync({
      store: local,
      call: async (action) => {
        if (action === 'cases.get') gets += 1
        return { ok: true, cases: [{ caseId: 'a', updatedAt: 10 }] }
      }
    })
    expect(await sync.pull()).toEqual({ pulled: 0, total: 1 })
    expect(gets).toBe(0)
  })

  it('pushes a cleaned session and removes by caseId', async () => {
    const local = fakeStore()
    const calls = []
    const sync = createCaseSync({
      store: local,
      call: async (action, data) => {
        calls.push([action, data])
        if (action === 'cases.save') return { ok: true, case: { caseId: data.session.id } }
        return { ok: true, deleted: true }
      }
    })
    await sync.push({ id: 'a', updatedAt: 1, asset: { data: 'AAAA', type: 'image' } })
    expect(calls[0][0]).toBe('cases.save')
    expect(calls[0][1].session.asset.data).toBeUndefined()
    expect(await sync.remove('a')).toBe(true)
  })

  it('turns a response error into a sync failure', async () => {
    const sync = createCaseSync({ store: fakeStore(), call: async () => ({ ok: false, error: { message: '云端已满' } }) })
    await expect(sync.push({ id: 'a' })).rejects.toMatchObject({ code: 'CASE_SYNC_FAILED', message: '云端已满' })
  })
})
