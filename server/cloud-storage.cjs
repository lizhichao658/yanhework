'use strict'
function invalid(message) { return Object.assign(new Error(message), { code: 'INVALID_MEDIA' }) }

// The SDK signs only a store-validated, ticket-bound cloud file ID. No URL from
// a client is fetched. Stream and bound the response before allocating a buffer.
async function downloadCloudFile(sdk, fileID, expectedBytes, fetcher = globalThis.fetch, options = {}) {
  if (!Number.isSafeInteger(expectedBytes) || expectedBytes < 1 || expectedBytes > 20 * 1024 * 1024) throw invalid('素材大小无效，未读取云端文件。')
  const timeoutMs = options.timeoutMs === undefined ? 15000 : options.timeoutMs
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 15000) throw invalid('素材读取时限无效。')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  let reader
  try {
    // Include signing in the read window. The SDK has its own request timeout;
    // a late signing result must never start a fresh download after expiry.
    const signed = await sdk.getTempFileURL({ fileList: [fileID] })
    controller.signal.throwIfAborted()
    const item = signed && signed.fileList && signed.fileList[0]
    if (!item || item.status !== 0 || item.fileID !== fileID || typeof item.tempFileURL !== 'string') throw invalid('云端素材链接不可用，请重新上传。')
    let url
    try { url = new URL(item.tempFileURL) } catch (_) { throw invalid('云端素材链接无效。') }
    if (url.protocol !== 'https:' || url.username || url.password) throw invalid('云端素材链接无效。')
    const response = await fetcher(url.href, { redirect: 'error', signal: controller.signal })
    if (!response.ok || !response.body || typeof response.body.getReader !== 'function') throw invalid('云端素材未能读取，请重新上传。')
    const length = response.headers.get('content-length')
    if (length !== null && (!/^\d+$/.test(length) || Number(length) > expectedBytes)) throw invalid('云端文件超过上传凭证声明的大小，已停止读取。')
    reader = response.body.getReader()
    const chunks = []; let total = 0
    while (true) {
      const part = await reader.read()
      if (part.done) break
      total += part.value.byteLength
      if (total > expectedBytes) throw invalid('云端文件超过上传凭证声明的大小，已停止读取。')
      chunks.push(Buffer.from(part.value))
    }
    if (total !== expectedBytes) throw invalid('云端文件大小与上传凭证不符，请重新上传。')
    return Buffer.concat(chunks, total)
  } catch (cause) {
    if (controller.signal.aborted) throw invalid('云端素材读取超时，本次需要人工核验，未调用模型。')
    throw cause
  } finally {
    clearTimeout(timer)
    controller.abort()
    if (reader) { try { await reader.cancel() } catch (_) { /* Already closed. */ } }
  }
}
module.exports = { downloadCloudFile }
