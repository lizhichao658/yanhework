import { describe, it, expect, vi } from 'vitest'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { downloadCloudFile } = require('../server/cloud-storage.cjs')
const id = 'cloud://test-env.bucket/yanhe-media/owner/a.jpg'
const sdk = { getTempFileURL: async () => ({ fileList: [{ status: 0, fileID: id, tempFileURL: 'https://bucket.cos.ap-shanghai.myqcloud.com/asset?signed=test' }] }) }
const response = (chunks, length) => ({ ok: true, headers: { get: () => length === undefined ? null : String(length) }, body: { getReader: () => { let i = 0; return { read: async () => i < chunks.length ? { done: false, value: new Uint8Array(chunks[i++]) } : { done: true }, cancel: async () => {} } } } })
describe('bounded reads from SDK-signed cloud object URLs', () => {
  it('never starts downloading if SDK signing returns after the read deadline', async () => {
    vi.useFakeTimers()
    try {
      let fetched = false
      const slowSdk = { getTempFileURL: () => new Promise(resolve => setTimeout(async () => resolve(await sdk.getTempFileURL()), 20)) }
      const pending = downloadCloudFile(slowSdk, id, 3, async () => { fetched = true; return response([[1, 2, 3]], 3) }, { timeoutMs: 10 })
      const checked = expect(pending).rejects.toMatchObject({ code: 'INVALID_MEDIA' })
      await vi.advanceTimersByTimeAsync(20)
      await checked
      expect(fetched).toBe(false)
    } finally { vi.useRealTimers() }
  })
  it('aborts an in-progress body read and cleans the reader without retrying', async () => {
    vi.useFakeTimers()
    try {
      let calls = 0; let cancelled = false; let observedSignal
      const pending = downloadCloudFile(sdk, id, 3, async (url, options) => {
        calls++; observedSignal = options.signal
        return { ok: true, headers: { get: () => '3' }, body: { getReader: () => ({
          read: () => new Promise((resolve, reject) => options.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true })),
          cancel: async () => { cancelled = true }
        }) } }
      }, { timeoutMs: 10 })
      const checked = expect(pending).rejects.toMatchObject({ code: 'INVALID_MEDIA' })
      await vi.advanceTimersByTimeAsync(10)
      await checked
      expect(observedSignal.aborted).toBe(true)
      expect(calls).toBe(1)
      expect(cancelled).toBe(true)
    } finally { vi.useRealTimers() }
  })
  it('reads the exact declared bytes and disables redirects', async () => {
    let options
    const bytes = await downloadCloudFile(sdk, id, 3, async (url, opts) => { options = opts; return response([[1], [2, 3]], 3) })
    expect([...bytes]).toEqual([1, 2, 3]); expect(options.redirect).toBe('error')
  })
  it('rejects an oversized declared response before reading its body', async () => {
    await expect(downloadCloudFile(sdk, id, 3, async () => response([[1, 2, 3, 4]], 4))).rejects.toMatchObject({ code: 'INVALID_MEDIA' })
  })
  it('stops an oversized stream even without a content length', async () => {
    await expect(downloadCloudFile(sdk, id, 3, async () => response([[1, 2], [3, 4]]))).rejects.toMatchObject({ code: 'INVALID_MEDIA' })
  })
  it('rejects short objects and SDK results for a different file', async () => {
    await expect(downloadCloudFile(sdk, id, 3, async () => response([[1]]))).rejects.toMatchObject({ code: 'INVALID_MEDIA' })
    const other = { getTempFileURL: async () => ({ fileList: [{ status: 0, fileID: 'other', tempFileURL: 'https://example.test/x' }] }) }
    await expect(downloadCloudFile(other, id, 3, () => { throw new Error('must not fetch') })).rejects.toMatchObject({ code: 'INVALID_MEDIA' })
  })
})
