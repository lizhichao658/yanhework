import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest'
import { MongoMemoryReplSet } from 'mongodb-memory-server-core'
import { MongoClient } from 'mongodb'
import { createRequire } from 'node:module'
import { randomUUID } from 'node:crypto'

const require = createRequire(import.meta.url)
const { createMongoDatabase } = require('../../server/mongo-database.cjs')
const { createCloudStore, COLLECTIONS, CLAIM_TTL_MS } = require('../../server/cloud-store.cjs')

const owner = 'openid_owner_A'
const other = 'openid_owner_B'
const envId = 'cloud1-yanhe-test'
const result = { summary: '已检查给定内容', findings: [] }
const usage = { promptTokens: 1000, completionTokens: 100, audioTokens: 0 }

let replSet
let client
const databases = []

beforeAll(async () => {
  // A single-node replica set is required for multi-document transactions.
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

let sequence = 0
const requestId = () => `request_safe_${String(++sequence).padStart(8, '0')}`

async function fixture(accountedCny = 0, limitCny = 30) {
  const dbName = `yanhe_it_${randomUUID().replace(/-/g, '')}`
  databases.push(dbName)
  const db = createMongoDatabase({ client, dbName })
  let instant = 1700000000000
  const options = { db, envId, now: () => instant }
  const store = createCloudStore(options)
  await store.initialize({ accountedCny, limitCny })
  return { db, store, options, advance: ms => { instant += ms } }
}

async function textJob(store, values = {}, user = owner) {
  return store.createJob(user, { requestId: requestId(), text: '手作糕点欢迎品尝', scene: 'laozihao', ...values })
}

async function mediaJob(store, user = owner) {
  const shape = { type: 'image', name: '招牌.jpg', size: 1024, duration: null }
  const ticket = await store.issueUpload(user, shape)
  return textJob(store, {
    asset: { ...shape, ticketId: ticket.ticketId, fileID: `cloud://${envId}.7463-${envId}-1300000000/${ticket.cloudPath}` }
  }, user)
}

describe('MongoDB storage adapter', () => {
  it('persists documents, orders find results and rolls back failed transactions', async () => {
    const { db } = await fixture()

    await db.transaction(async tx => {
      await tx.set('contract', 'a', { createdAt: 2, value: 'two' })
      await tx.set('contract', 'b', { createdAt: 1, value: 'one' })
      expect(await tx.get('contract', 'a')).toMatchObject({ value: 'two' })
    })

    expect(await db.get('contract', 'a')).toMatchObject({ value: 'two' })
    expect(await db.get('contract', 'missing')).toBeNull()

    const rows = await db.find('contract', {}, 10)
    expect(rows.map(row => row.value)).toEqual(['one', 'two'])
    expect(rows.every(row => !Object.hasOwn(row, '_id'))).toBe(true)

    await expect(db.transaction(async tx => {
      await tx.set('contract', 'c', { createdAt: 3, value: 'three' })
      throw new Error('boom')
    })).rejects.toThrow('boom')
    expect(await db.get('contract', 'c')).toBeNull()
  })

  it('serializes concurrent initialization across independently created stores', async () => {
    const dbName = `yanhe_it_${randomUUID().replace(/-/g, '')}`
    databases.push(dbName)
    const db = createMongoDatabase({ client, dbName })
    const a = createCloudStore({ db, envId })
    const b = createCloudStore({ db, envId })
    const answers = await Promise.allSettled([
      a.initialize({ limitCny: 30, accountedCny: 7 }),
      b.initialize({ limitCny: 30, accountedCny: 9 })
    ])
    expect(answers.filter(answer => answer.status === 'fulfilled')).toHaveLength(1)
    expect(answers.find(answer => answer.status === 'rejected').reason.code).toBe('BUDGET_ALREADY_INITIALIZED')
    expect([7, 9]).toContain((await a.summary()).accountedCny)
  })

  it('binds repeated requests to one job without double reservation', async () => {
    const { db, store, options } = await fixture()
    const id = requestId()
    const payload = { requestId: id, text: '手作糕点', scene: 'laozihao' }
    const b = createCloudStore(options)
    const [first, second] = await Promise.all([store.createJob(owner, payload), b.createJob(owner, payload)])
    expect(first).toEqual(second)
    expect(first.status).toBe('queued')
    expect((await db.find(COLLECTIONS.jobs, {}, 100)).length).toBe(1)
    expect((await store.summary()).accountedCny).toBe(0)
    await expect(store.createJob(owner, { ...payload, text: '其他内容' })).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' })
    expect((await store.createJob(other, payload)).jobId).not.toBe(first.jobId)
  })

  it('permits exactly one concurrent claim across many store instances', async () => {
    const { store, options } = await fixture(1)
    const job = await mediaJob(store)
    const claims = await Promise.allSettled(Array.from({ length: 12 }, () => createCloudStore(options).claimJob(job.jobId, null)))
    expect(claims.filter(value => value.status === 'fulfilled')).toHaveLength(1)
    expect(claims.filter(value => value.status === 'rejected').every(value => value.reason.code === 'JOB_ALREADY_CLAIMED')).toBe(true)
    expect((await store.summary()).accountedCny).toBe(14)
  })

  it('settles one successful reservation once despite concurrent asynchronous finishes', async () => {
    const { store, options } = await fixture(1)
    const job = await mediaJob(store)
    const claim = await store.claimJob(job.jobId, owner)
    await store.beginInvocation(job.jobId, claim.claimToken)
    const finishes = await Promise.all(Array.from({ length: 8 }, () => createCloudStore(options).finishJob(job.jobId, claim.claimToken, { result, usage })))
    expect(finishes.every(value => value.status === 'completed')).toBe(true)
    expect((await store.summary()).accountedCny).toBe(1.00107)
    expect(finishes[0].accountingState).toBe('estimated')
  })

  it('commits stale recovery even when the next claim exceeds the remaining cap', async () => {
    const { store, advance } = await fixture(10)
    const old = await mediaJob(store)
    await store.claimJob(old.jobId, null)
    const next = await mediaJob(store)
    advance(CLAIM_TTL_MS)
    await expect(store.claimJob(next.jobId, null)).rejects.toMatchObject({ code: 'BUDGET_LIMIT' })
    expect((await store.getJob(owner, { jobId: old.jobId })).status).toBe('uncertain')
    expect((await store.getJob(owner, { jobId: next.jobId })).status).toBe('queued')
    expect((await store.summary()).accountedCny).toBe(23)
  })

  it('returns queued documents in creation order with an explicit bound', async () => {
    const { store, advance } = await fixture()
    const first = await textJob(store)
    advance(1)
    await textJob(store)
    expect((await store.findQueued()).map(job => job.jobId)).toEqual([first.jobId])
    expect(await store.findQueued(2)).toHaveLength(2)
    await store.claimJob(first.jobId, null)
    expect(await store.findQueued(2)).toHaveLength(1)
    await expect(store.findQueued(101)).rejects.toMatchObject({ code: 'INVALID_REQUEST' })
  })
})
