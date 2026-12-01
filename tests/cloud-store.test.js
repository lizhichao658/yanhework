import { describe, it, expect } from 'vitest'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { createCloudStore, COLLECTIONS, CLAIM_TTL_MS, UPLOAD_TTL_MS, MAX_RESULT_BYTES } = require('../server/cloud-store.cjs')
const clone = value => value === undefined ? undefined : structuredClone(value)
const owner = 'openid_owner_A'
const other = 'openid_owner_B'
const envId = 'cloud1-yanhe-test'
const result = { summary: '已检查给定内容', findings: [] }
const usage = { promptTokens: 1000, completionTokens: 100, audioTokens: 0 }

// Serializable transactions share a durable backing map across store instances.
// A failed callback rolls back its writes, as the production adapter must do.
function database() {
  let tables = new Map()
  let tail = Promise.resolve()
  const table = (all, collection) => {
    if (!all.has(collection)) all.set(collection, new Map())
    return all.get(collection)
  }
  const read = (all, collection, id) => clone(table(all, collection).get(id) ?? null)
  return {
    get: async (collection, id) => read(tables, collection, id),
    find: async (collection, query, limit) => [...table(tables, collection).values()]
      .filter(doc => Object.entries(query).every(([key, value]) => doc[key] === value))
      .sort((a, b) => a.createdAt - b.createdAt || String(a.jobId || a.ticketId).localeCompare(String(b.jobId || b.ticketId)))
      .slice(0, limit).map(clone),
    transaction(callback) {
      const operation = tail.then(async () => {
        const working = structuredClone(tables)
        const value = await callback({
          get: async (collection, id) => read(working, collection, id),
          set: async (collection, id, doc) => { table(working, collection).set(id, clone(doc)) }
        })
        tables = working
        return clone(value)
      })
      tail = operation.catch(() => {})
      return operation
    },
    corrupt(collection, id, value) { table(tables, collection).set(id, clone(value)) },
    count(collection) { return table(tables, collection).size }
  }
}

async function fixture(accountedCny = 0, limitCny = 30) {
  const db = database()
  let instant = 1700000000000
  const options = { db, envId, now: () => instant }
  const store = createCloudStore(options)
  await store.initialize({ accountedCny, limitCny })
  return { db, store, options, advance: ms => { instant += ms } }
}

let sequence = 0
const requestId = () => `request_safe_${String(++sequence).padStart(8, '0')}`
async function textJob(store, values = {}, user = owner) {
  return store.createJob(user, { requestId: requestId(), text: '手作糕点欢迎品尝', scene: 'laozihao', ...values })
}
async function assetInput(store, user = owner, values = {}) {
  const shape = { type: 'image', name: '招牌.jpg', size: 1024, duration: null, ...values }
  const ticket = await store.issueUpload(user, shape)
  return { ...shape, ticketId: ticket.ticketId, fileID: `cloud://${envId}.7463-${envId}-1300000000/${ticket.cloudPath}` }
}
async function mediaJob(store, user = owner) {
  return textJob(store, { asset: await assetInput(store, user) }, user)
}

describe('persistent cloud budget and idempotent queue', () => {
  it('fails closed without initialization and rejects corrupt persisted accounting', async () => {
    const db = database()
    const store = createCloudStore({ db, envId })
    await expect(store.summary()).rejects.toMatchObject({ code: 'BUDGET_NOT_INITIALIZED' })
    await expect(textJob(store)).rejects.toMatchObject({ code: 'BUDGET_NOT_INITIALIZED' })
    await expect(store.issueUpload(owner, { type: 'image', name: 'a.png', size: 1 })).rejects.toMatchObject({ code: 'BUDGET_NOT_INITIALIZED' })
    await store.initialize({ limitCny: 30, accountedCny: 5 })
    const before = await db.get(COLLECTIONS.meta, 'budget')
    db.corrupt(COLLECTIONS.meta, 'budget', { ...before, accountedCny: -1 })
    await expect(store.summary()).rejects.toMatchObject({ code: 'BUDGET_CORRUPT' })
    await expect(textJob(store)).rejects.toMatchObject({ code: 'BUDGET_CORRUPT' })
  })

  it('initializes once from aggregate history and never overwrites an existing document', async () => {
    const { store, db } = await fixture(8.5)
    expect(await store.summary()).toMatchObject({ limitCny: 30, accountedCny: 8.5, remainingCny: 21.5 })
    await expect(store.initialize({ limitCny: 30, accountedCny: 0 })).rejects.toMatchObject({ code: 'BUDGET_ALREADY_INITIALIZED' })
    expect((await db.get(COLLECTIONS.meta, 'budget')).accountedCny).toBe(8.5)
    expect(() => createCloudStore({ db, envId, budgetLimit: 31 })).toThrow('30')
    await expect(createCloudStore({ db: database(), envId }).initialize({ limitCny: 31, accountedCny: 0 })).rejects.toMatchObject({ code: 'INVALID_BASELINE' })
    await expect(createCloudStore({ db: database(), envId }).initialize({ limitCny: 30, accountedCny: 31 })).rejects.toMatchObject({ code: 'INVALID_BASELINE' })
  })

  it('serializes concurrent initialization across independently created stores', async () => {
    const db = database()
    const a = createCloudStore({ db, envId })
    const b = createCloudStore({ db, envId })
    const answers = await Promise.allSettled([a.initialize({ limitCny: 30, accountedCny: 7 }), b.initialize({ limitCny: 30, accountedCny: 9 })])
    expect(answers.filter(answer => answer.status === 'fulfilled')).toHaveLength(1)
    expect(answers.find(answer => answer.status === 'rejected').reason.code).toBe('BUDGET_ALREADY_INITIALIZED')
    expect([7, 9]).toContain((await a.summary()).accountedCny)
  })

  it('binds repeated requests to the same payload without reserving or creating again', async () => {
    const { store, options, db } = await fixture()
    const id = requestId()
    const payload = { requestId: id, text: '手作糕点', scene: 'laozihao' }
    const b = createCloudStore(options)
    const [first, second] = await Promise.all([store.createJob(owner, payload), b.createJob(owner, payload)])
    expect(first).toEqual(second)
    expect(first.status).toBe('queued')
    expect(db.count(COLLECTIONS.jobs)).toBe(1)
    expect((await store.summary()).accountedCny).toBe(0)
    await expect(store.createJob(owner, { ...payload, text: '其他内容' })).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' })
    await expect(store.createJob(owner, { ...payload, scene: 'feiyi' })).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' })
    expect((await store.createJob(other, payload)).jobId).not.toBe(first.jobId)
  })

  it('does not allow ambiguous concatenations of owner and request ID to share a job', async () => {
    const { store } = await fixture()
    const first = await textJob(store, { requestId: 'b12345678901234567' }, 'a')
    const second = await textJob(store, { requestId: '12345678901234567' }, 'ab')
    expect(first.jobId).not.toBe(second.jobId)
  })

  it('only exposes a job to its owner, by job ID or request ID', async () => {
    const { store } = await fixture()
    const job = await textJob(store)
    expect((await store.getJob(owner, { requestId: job.requestId })).jobId).toBe(job.jobId)
    await expect(store.getJob(other, { jobId: job.jobId })).rejects.toMatchObject({ code: 'JOB_NOT_FOUND' })
    await expect(store.getJob(other, { requestId: job.requestId })).rejects.toMatchObject({ code: 'JOB_NOT_FOUND' })
    await expect(store.claimJob(job.jobId, other)).rejects.toMatchObject({ code: 'JOB_NOT_FOUND' })
    await expect(store.claimJob(job.jobId)).rejects.toMatchObject({ code: 'IDENTITY_REQUIRED' })
    expect((await store.getJob(owner, { jobId: job.jobId })).status).toBe('queued')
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

describe('upload ownership, expiry and cloud namespace validation', () => {
  it('issues a UUID path under the current owner with a one hour expiry', async () => {
    const { store } = await fixture()
    const ticket = await store.issueUpload(owner, { type: 'image', name: '照片.JPEG', size: 8 * 1024 * 1024 })
    expect(ticket.ticketId).toMatch(/^[\da-f-]{36}$/)
    expect(ticket.cloudPath).toBe(`yanhe-media/${owner}/${ticket.ticketId}.jpg`)
    expect(ticket.expiresAt).toBe(1700000000000 + UPLOAD_TTL_MS)
  })

  it('rejects invalid sizes, duration, extensions and unsafe owner paths before writing', async () => {
    const { store, db } = await fixture()
    const issue = values => store.issueUpload(owner, { type: 'image', name: 'a.jpg', size: 1, ...values })
    await expect(issue({ size: 8 * 1024 * 1024 + 1 })).rejects.toMatchObject({ code: 'MEDIA_TOO_LARGE' })
    await expect(issue({ size: -1 })).rejects.toMatchObject({ code: 'INVALID_MEDIA' })
    await expect(issue({ name: '../a.jpg' })).rejects.toMatchObject({ code: 'INVALID_MEDIA' })
    await expect(issue({ name: 'a.exe' })).rejects.toMatchObject({ code: 'UNSUPPORTED_MEDIA' })
    await expect(issue({ type: 'video', name: 'a.mp4', duration: 61 })).rejects.toMatchObject({ code: 'MEDIA_TOO_LONG' })
    await expect(issue({ type: 'audio', name: 'a.mp3', duration: 0 })).rejects.toMatchObject({ code: 'INVALID_MEDIA' })
    await expect(issue({ type: 'audio', name: 'a.mp3', duration: 60, size: 20 * 1024 * 1024 + 1 })).rejects.toMatchObject({ code: 'MEDIA_TOO_LARGE' })
    await expect(store.issueUpload('../other', { type: 'image', name: 'a.jpg', size: 1 })).rejects.toMatchObject({ code: 'IDENTITY_REQUIRED' })
    expect(db.count(COLLECTIONS.uploads)).toBe(0)
  })

  it('consumes a ticket exactly once but permits the original idempotent replay', async () => {
    const { store, advance } = await fixture()
    const asset = await assetInput(store)
    const job = await textJob(store, { asset })
    await expect(textJob(store, { asset })).rejects.toMatchObject({ code: 'UPLOAD_USED' })
    advance(UPLOAD_TTL_MS + 1)
    expect((await textJob(store, { requestId: job.requestId, asset })).jobId).toBe(job.jobId)
    expect(await store.cleanupExpired()).toEqual([])
  })

  it('rejects expired and cross-user upload tickets without consuming them', async () => {
    const { store, advance, db } = await fixture()
    const asset = await assetInput(store)
    await expect(textJob(store, { asset }, other)).rejects.toMatchObject({ code: 'INVALID_UPLOAD' })
    expect((await db.get(COLLECTIONS.uploads, asset.ticketId)).status).toBe('issued')
    advance(UPLOAD_TTL_MS)
    await expect(textJob(store, { asset })).rejects.toMatchObject({ code: 'UPLOAD_EXPIRED' })
    expect((await store.cleanupExpired()).map(ticket => ticket.ticketId)).toEqual([asset.ticketId])
  })

  it('accepts real environment bucket suffixes and rejects URLs, other namespaces and path tricks', async () => {
    const { store, db } = await fixture()
    const asset = await assetInput(store)
    const badIDs = [
      asset.fileID.replace(envId, 'different-env'),
      asset.fileID.replace(`${envId}.`, `${envId}-evil.`),
      asset.fileID.replace(`${envId}.`, `${envId}./`),
      asset.fileID.replace('cloud://', 'https://'),
      asset.fileID.replace('/yanhe-media/', '/yanhe-media/../yanhe-media/'),
      asset.fileID.replace('/yanhe-media/', '/%79anhe-media/'),
      asset.fileID.replace(`/${owner}/`, `/${other}/`),
      `${asset.fileID}?download=1`,
      asset.fileID.replace('/yanhe-media/', '\\yanhe-media\\')
    ]
    for (const fileID of badIDs) await expect(textJob(store, { asset: { ...asset, fileID } })).rejects.toMatchObject({ code: 'INVALID_UPLOAD' })
    await expect(textJob(store, { asset: { ...asset, size: 2048 } })).rejects.toMatchObject({ code: 'INVALID_UPLOAD' })
    expect((await db.get(COLLECTIONS.uploads, asset.ticketId)).status).toBe('issued')
    expect((await textJob(store, { asset })).status).toBe('queued')
  })
})

describe('atomic claims, completion and conservative budget accounting', () => {
  it('permits exactly one concurrent claim across many store instances', async () => {
    const { store, options } = await fixture(1)
    const job = await mediaJob(store)
    const claims = await Promise.allSettled(Array.from({ length: 12 }, () => createCloudStore(options).claimJob(job.jobId, null)))
    expect(claims.filter(value => value.status === 'fulfilled')).toHaveLength(1)
    expect(claims.filter(value => value.status === 'rejected').every(value => value.reason.code === 'JOB_ALREADY_CLAIMED')).toBe(true)
    expect((await store.summary()).accountedCny).toBe(14)
    expect((await createCloudStore(options).summary()).accountedCny).toBe(14)
  })

  it('holds one global in-flight slot and does not reserve a busy queued job', async () => {
    const { store, options } = await fixture()
    const a = await textJob(store)
    const b = await mediaJob(store)
    await store.claimJob(a.jobId, owner)
    await expect(createCloudStore(options).claimJob(b.jobId, null)).rejects.toMatchObject({ code: 'SERVICE_BUSY' })
    expect((await store.getJob(owner, { jobId: b.jobId })).status).toBe('queued')
    expect((await store.summary()).accountedCny).toBe(0.1)
  })

  it('enforces a persisted shared cap without resetting it after a restart', async () => {
    const { store, options } = await fixture(29.95)
    const job = await textJob(store)
    await expect(createCloudStore(options).claimJob(job.jobId, owner)).rejects.toMatchObject({ code: 'BUDGET_LIMIT' })
    expect((await store.getJob(owner, { jobId: job.jobId })).status).toBe('queued')
    expect((await store.summary()).accountedCny).toBe(29.95)
    await expect(store.initialize({ limitCny: 30, accountedCny: 0 })).rejects.toMatchObject({ code: 'BUDGET_ALREADY_INITIALIZED' })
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
    await store.finishJob(job.jobId, claim.claimToken, { result, usage: { promptTokens: 1, completionTokens: 0, audioTokens: 0 } })
    expect((await store.summary()).accountedCny).toBe(1.00107)
  })

  it('retains reservations for failed calls or successful output with unknown usage', async () => {
    const { store } = await fixture()
    const first = await mediaJob(store)
    const a = await store.claimJob(first.jobId, null)
    await store.beginInvocation(first.jobId, a.claimToken)
    const failed = await store.finishJob(first.jobId, a.claimToken, { error: { code: 'MODEL_TIMEOUT', message: '审核超时，请人工核验。' }, usage })
    expect(failed).toMatchObject({ status: 'failed', accountedCny: 13, accountingState: 'reserved' })
    const second = await mediaJob(store)
    const b = await store.claimJob(second.jobId, null)
    const completed = await store.finishJob(second.jobId, b.claimToken, { result, usage: { promptTokens: 100, completionTokens: 0 } })
    expect(completed).toMatchObject({ status: 'completed', accountedCny: 13, accountingState: 'reserved' })
    expect((await store.summary()).accountedCny).toBe(26)
    await expect(store.claimJob(first.jobId, null)).rejects.toMatchObject({ code: 'JOB_ALREADY_CLAIMED' })
  })

  it('refunds a confirmed pre-invocation validation failure once', async () => {
    const { store } = await fixture(1)
    const job = await mediaJob(store)
    const claim = await store.claimJob(job.jobId, null)
    const completion = { error: { code: 'INVALID_MEDIA', message: '素材无法解析。' }, noInvocation: true }
    expect(await store.finishJob(job.jobId, claim.claimToken, completion)).toMatchObject({ status: 'failed', accountedCny: 0, accountingState: 'released_before_invocation' })
    await store.finishJob(job.jobId, claim.claimToken, completion)
    expect((await store.summary()).accountedCny).toBe(1)
  })

  it('persists the paid-call marker, rejects duplicate starts and refuses post-marker refunds', async () => {
    const { store, options } = await fixture()
    const job = await mediaJob(store)
    const claim = await store.claimJob(job.jobId, null)
    const attempts = await Promise.allSettled([store.beginInvocation(job.jobId, claim.claimToken), createCloudStore(options).beginInvocation(job.jobId, claim.claimToken)])
    expect(attempts.filter(answer => answer.status === 'fulfilled')).toHaveLength(1)
    expect(attempts.find(answer => answer.status === 'rejected').reason.code).toBe('INVOCATION_ALREADY_STARTED')
    await expect(store.finishJob(job.jobId, claim.claimToken, { error: { code: 'MODEL_TIMEOUT', message: '已进入调用阶段。' }, noInvocation: true })).rejects.toMatchObject({ code: 'INVOCATION_ALREADY_STARTED' })
    expect((await store.summary()).accountedCny).toBe(13)
    expect((await store.getJob(owner, { jobId: job.jobId })).status).toBe('processing')
    await store.finishJob(job.jobId, claim.claimToken, { error: { code: 'MODEL_TIMEOUT', message: '费用不明，请核对。' } })
    expect((await store.summary()).accountedCny).toBe(13)
  })

  it('rejects wrong claim tokens and oversized results without changing accounting', async () => {
    const { store } = await fixture()
    const job = await textJob(store)
    const claim = await store.claimJob(job.jobId, null)
    const wrong = '00000000-0000-4000-8000-000000000000'
    await expect(store.beginInvocation(job.jobId, wrong)).rejects.toMatchObject({ code: 'INVALID_CLAIM' })
    await expect(store.finishJob(job.jobId, wrong, { result, usage })).rejects.toMatchObject({ code: 'INVALID_CLAIM' })
    await expect(store.finishJob(job.jobId, claim.claimToken, { result: { data: 'x'.repeat(MAX_RESULT_BYTES) }, usage })).rejects.toMatchObject({ code: 'INVALID_RESULT' })
    expect((await store.summary()).accountedCny).toBe(0.1)
    expect((await store.getJob(owner, { jobId: job.jobId })).status).toBe('processing')
  })

  it('keeps actual usage above the cap visible and blocks later spending', async () => {
    const { store } = await fixture()
    const job = await textJob(store)
    const claim = await store.claimJob(job.jobId, null)
    await store.finishJob(job.jobId, claim.claimToken, { result, usage: { promptTokens: 50000000, completionTokens: 1, audioTokens: 0 } })
    expect(await store.summary()).toMatchObject({ accountedCny: 40.000003, remainingCny: 0 })
    const next = await textJob(store)
    await expect(store.claimJob(next.jobId, null)).rejects.toMatchObject({ code: 'BUDGET_LIMIT' })
  })

  it('marks stale in-flight work uncertain, preserves its reserve, and allows a different queued job', async () => {
    const { store, advance, db } = await fixture()
    const old = await mediaJob(store)
    const oldClaim = await store.claimJob(old.jobId, null)
    await store.beginInvocation(old.jobId, oldClaim.claimToken)
    const next = await mediaJob(store)
    advance(CLAIM_TTL_MS)
    const nextClaim = await store.claimJob(next.jobId, null)
    expect((await store.getJob(owner, { jobId: old.jobId })).status).toBe('uncertain')
    expect((await store.summary()).accountedCny).toBe(26)
    await expect(store.finishJob(old.jobId, oldClaim.claimToken, { result, usage })).rejects.toMatchObject({ code: 'JOB_UNCERTAIN' })
    await expect(store.claimJob(old.jobId, null)).rejects.toMatchObject({ code: 'SERVICE_BUSY' })
    expect((await db.get(COLLECTIONS.meta, 'budget')).activeJobId).toBe(next.jobId)
    await store.finishJob(next.jobId, nextClaim.claimToken, { result, usage })
    expect((await store.summary()).accountedCny).toBe(13.00107)
    await expect(store.claimJob(old.jobId, null)).rejects.toMatchObject({ code: 'JOB_UNCERTAIN' })
  })

  it('commits stale recovery even when the next claim exceeds the remaining cap', async () => {
    const { store, advance, db } = await fixture(10)
    const old = await mediaJob(store)
    await store.claimJob(old.jobId, null)
    const next = await mediaJob(store)
    advance(CLAIM_TTL_MS)
    await expect(store.claimJob(next.jobId, null)).rejects.toMatchObject({ code: 'BUDGET_LIMIT' })
    expect((await store.getJob(owner, { jobId: old.jobId })).status).toBe('uncertain')
    expect((await store.getJob(owner, { jobId: next.jobId })).status).toBe('queued')
    expect((await db.get(COLLECTIONS.meta, 'budget')).activeJobId).toBeNull()
    expect((await store.summary()).accountedCny).toBe(23)
  })

  it('does not start a paid call after its claim has expired', async () => {
    const { store, advance, db } = await fixture()
    const job = await textJob(store)
    const claim = await store.claimJob(job.jobId, null)
    advance(CLAIM_TTL_MS)
    await expect(store.beginInvocation(job.jobId, claim.claimToken)).rejects.toMatchObject({ code: 'JOB_UNCERTAIN' })
    expect((await store.getJob(owner, { jobId: job.jobId })).status).toBe('uncertain')
    expect((await store.summary()).accountedCny).toBe(0.1)
    expect((await db.get(COLLECTIONS.meta, 'budget')).activeJobId).toBeNull()
  })
})


describe('durable chat subbudget and mixed queue',()=>{
  const body=()=>require('../miniprogram/utils/chat-state').makeInput(require('../miniprogram/utils/review-workflow').createSession({text:'构造测试素材',scene:'other',analysis:{ok:true,violations:[]}}),'请解释风险')
  const create=(store,id,value=body())=>store.createJob(owner,{requestId:id,kind:'chat',scene:'other',asset:null,text:JSON.stringify(value)})
  it('binds chat kind to idempotency and rejects media context',async()=>{
    const {store}=await fixture(); const value=body(); const id=requestId()
    const first=await create(store,id,value); expect((await create(store,id,value)).jobId).toBe(first.jobId)
    await expect(textJob(store,{requestId:id,text:JSON.stringify(value),scene:'other'})).rejects.toMatchObject({code:'IDEMPOTENCY_CONFLICT'})
    await expect(store.createJob(owner,{requestId:requestId(),kind:'chat',scene:'other',text:JSON.stringify(value),asset:{type:'image'}})).rejects.toMatchObject({code:'INVALID_REQUEST'})
  })
  it('settles both counters and retains unknown chat charges',async()=>{
    const {store}=await fixture(); const job=await create(store,requestId()); const claim=await store.claimJob(job.jobId,owner)
    expect(await store.summary()).toMatchObject({accountedCny:0.1,chatAccountedCny:0.1,chatLimitCny:5})
    await store.beginInvocation(job.jobId,claim.claimToken)
    await store.finishJob(job.jobId,claim.claimToken,{result:{kind:'chat'},usage})
    expect(await store.summary()).toMatchObject({accountedCny:0.00107,chatAccountedCny:0.00107})
    const second=await create(store,requestId()); const claimed=await store.claimJob(second.jobId,owner)
    await store.beginInvocation(second.jobId,claimed.claimToken)
    await store.finishJob(second.jobId,claimed.claimToken,{error:{code:'MODEL_TIMEOUT',message:'测试超时'}})
    expect(await store.summary()).toMatchObject({accountedCny:0.10107,chatAccountedCny:0.10107})
  })
  it('does not leave a budget-rejected chat at the head of the audit queue',async()=>{
    const {store,db}=await fixture(5); const first=await create(store,requestId()); const audit=await textJob(store)
    const meta=await db.get(COLLECTIONS.meta,'budget'); db.corrupt(COLLECTIONS.meta,'budget',{...meta,chatAccountedCny:5})
    await expect(store.claimJob(first.jobId,owner)).rejects.toMatchObject({code:'BUDGET_LIMIT'})
    expect((await store.getJob(owner,{jobId:first.jobId})).status).toBe('failed')
    expect((await store.findQueued())[0].jobId).toBe(audit.jobId)
    await expect(create(store,requestId())).rejects.toMatchObject({code:'BUDGET_LIMIT'})
    expect((await store.claimJob(audit.jobId,owner)).job.kind).toBeUndefined()
  })
})
