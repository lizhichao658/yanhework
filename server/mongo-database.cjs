'use strict'

// MongoDB implementation of the storage contract used by createCloudStore:
// get(collection, id), find(collection, equality, limit) ordered by createdAt,
// and transaction(callback) whose tx exposes get/set. MongoDB transactions
// require a replica set; the callback commits only when it resolves.
//
// The document _id is the store's external id (jobId, ticketId or "budget").
// _id is a storage detail, so it is stripped from every value returned to the
// store — this keeps results identical to the in-memory adapter used by tests.
function createMongoDatabase({ client, dbName } = {}) {
  if (!client || typeof client.db !== 'function') throw new Error('MongoDB 客户端无效')
  if (typeof dbName !== 'string' || !dbName) throw new Error('MongoDB 数据库名无效')
  const db = client.db(dbName)

  const reader = session => async (collection, id) => {
    const options = { projection: { _id: 0 } }
    if (session) options.session = session
    return (await db.collection(collection).findOne({ _id: id }, options)) || null
  }
  const writer = session => async (collection, id, value) => {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('MongoDB 文档格式无效')
    const data = { ...value }
    delete data._id
    const options = { upsert: true }
    if (session) options.session = session
    await db.collection(collection).replaceOne({ _id: id }, { _id: id, ...data }, options)
  }
  const read = reader(null)

  function retryable(error) {
    return error && (error.code === 11000 || error.code === 112 || error.codeName === 'WriteConflict' ||
      typeof error.hasErrorLabel === 'function' && error.hasErrorLabel('TransientTransactionError'))
  }

  return {
    get: read,
    async find(collection, equality, limit) {
      return db.collection(collection)
        .find(equality, { projection: { _id: 0 } })
        .sort({ createdAt: 1, _id: 1 })
        .limit(limit)
        .toArray()
    },
    async transaction(callback) {
      const session = client.startSession()
      try {
        for (let attempt = 0; ; attempt += 1) {
          try {
            let value
            await session.withTransaction(async () => {
              value = await callback({ get: reader(session), set: writer(session) })
            }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } })
            return value
          } catch (error) {
            if (attempt >= 3 || !retryable(error)) throw error
            // A duplicate _id from an upsert race aborts the transaction without
            // a transient label; rerun the callback so it can observe the winner.
            await new Promise(resolve => setTimeout(resolve, 20 * (attempt + 1)))
          }
        }
      } finally {
        await session.endSession()
      }
    },
    async close() {
      await client.close()
    }
  }
}

module.exports = { createMongoDatabase }
