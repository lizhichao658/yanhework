import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest'
import { MongoMemoryReplSet } from 'mongodb-memory-server-core'
import { MongoClient } from 'mongodb'
import { createRequire } from 'node:module'
import { randomUUID } from 'node:crypto'

const require = createRequire(import.meta.url)
const { createMongoDatabase } = require('../../server/mongo-database.cjs')
const { createCaseRepo } = require('../../server/cloud-cases.cjs')

let replSet
let client
const databases = []

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } })
  client = await MongoClient.connect(replSet.getUri())
}, 600000)

afterAll(async () => {
  if (client) await client.close()
  if (replSet) await replSet.stop()
})

afterEach(async () => {
  while (databases.length) await client.db(databases.pop()).dropDatabase()
})

function session(id, patch = {}) {
  return {
    id, title: '云端案例', scene: 'feiyi', modality: 'text', revision: 2,
    originalText: '原始文案', draftText: '当前文案',
    provider: { status: 'completed', model: 'doubao-seed-2-1-lite-260915' },
    asset: { type: 'text' },
    platforms: { xhs: 'x', douyin: 'd', wechat: 'w' },
    manualTasks: [{ id: 't1', status: 'pending' }], findings: [], suggestions: [], events: [],
    ...patch
  }
}

async function fixture() {
  const dbName = `yanhe_cases_${randomUUID().replace(/-/g, '')}`
  databases.push(dbName)
  let at = 1700000000000
  const db = createMongoDatabase({ client, dbName })
  const repo = createCaseRepo({ db, now: () => at })
  return { repo, advance: ms => { at += ms } }
}

describe('cloud case repository on a real mongod replica set', () => {
  it('saves, lists, reads and soft-deletes one case', async () => {
    const { repo } = await fixture()
    const id = 'review-202612010000001-aaaaaa'
    const saved = await repo.save('owner_A', session(id))
    expect(saved).toMatchObject({ caseId: id, pendingCount: 1 })
    const list = await repo.list('owner_A')
    expect(list).toHaveLength(1)
    expect(list[0].title).toBe('云端案例')
    const full = await repo.get('owner_A', id)
    expect(full.draftText).toBe('当前文案')
    expect(await repo.remove('owner_A', id)).toBe(true)
    expect(await repo.list('owner_A')).toHaveLength(0)
    expect(await repo.get('owner_A', id)).toBeNull()
  })

  it('isolates two owners', async () => {
    const { repo } = await fixture()
    await repo.save('owner_A', session('review-202612010000002-bbbbbb'))
    expect(await repo.list('owner_B')).toEqual([])
    expect(await repo.get('owner_B', 'review-202612010000002-bbbbbb')).toBeNull()
  })

  it('upserts the same caseId and keeps createdAt', async () => {
    const { repo, advance } = await fixture()
    const id = 'review-202612010000003-cccccc'
    const first = await repo.save('owner_A', session(id))
    advance(5000)
    const second = await repo.save('owner_A', session(id, { draftText: '改后', asset: { type: 'text', data: 'AAAA' } }))
    expect(second.createdAt).toBe(first.createdAt)
    expect(second.updatedAt).toBe(first.updatedAt + 5000)
    expect(await repo.list('owner_A')).toHaveLength(1)
    expect((await repo.get('owner_A', id)).asset.data).toBeUndefined()
  })
})
