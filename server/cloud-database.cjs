'use strict'

// wx-server-sdk wraps document writes as {data}; its transaction documents use
// the same API. Configure throwOnNotFound:false so missing != database failure.
function createDatabaseAdapter(database) {
  const document = (source, collection, id) => source.collection(collection).doc(id)
  const read = async (source, collection, id) => {
    const response = await document(source, collection, id).get()
    if (!response || !Object.prototype.hasOwnProperty.call(response, 'data')) throw new Error('数据库未返回有效文档')
    if (response.data === null || response.data === undefined) return null
    if (Array.isArray(response.data)) {
      if (response.data.length > 1) throw new Error('文档查询返回多条记录')
      return response.data[0] || null
    }
    if (typeof response.data !== 'object') throw new Error('数据库文档格式异常')
    return response.data
  }
  return {
    get: (collection, id) => read(database, collection, id),
    async find(collection, equality, limit) {
      const response = await database.collection(collection).where(equality).orderBy('createdAt', 'asc').limit(limit).get()
      if (!response || !Array.isArray(response.data)) throw new Error('数据库未返回有效列表')
      return response.data
    },
    transaction(callback) {
      return database.runTransaction(transaction => callback({
        get: (collection, id) => read(transaction, collection, id),
        set(collection, id, value) {
          const data = Object.assign({}, value)
          delete data._id
          return document(transaction, collection, id).set({ data })
        }
      }))
    }
  }
}
module.exports = { createDatabaseAdapter }
