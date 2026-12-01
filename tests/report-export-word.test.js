import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const exporter = require('../miniprogram/utils/report-export')
const flow = require('../miniprogram/utils/review-workflow')

function harness(platform = 'devtools') {
  const files = new Map()
  const state = { clipboard: '' }
  const fileSystem = { writeFile: vi.fn(options => { files.set(options.filePath, options.data); options.success() }) }
  const wx = {
    env: { USER_DATA_PATH: '/word-test' },
    getDeviceInfo: () => ({ platform }),
    canIUse: () => true,
    getFileSystemManager: () => fileSystem,
    setClipboardData: vi.fn(options => { state.clipboard = options.data; options.success() }),
    openDocument: vi.fn(options => options.success()),
    shareFileMessage: vi.fn(options => options.success()),
    saveFileToDisk: vi.fn(options => options.success())
  }
  vi.stubGlobal('wx', wx)
  const record = flow.createSession({ text: '【虚构导出测试】手作糕点，欢迎品尝。', scene: 'other', analysis: { ok: true, violations: [] } })
  return { wx, files, fileSystem, state, record }
}

function expectWord(app, result) {
  expect(result.fileName).toMatch(/\.docx$/)
  const data = app.files.get(result.path)
  expect(data).toBeInstanceOf(ArrayBuffer)
  expect([...new Uint8Array(data).slice(0, 4)]).toEqual([80, 75, 3, 4])
  const xml = new TextDecoder().decode(new Uint8Array(data))
  expect(xml).toContain('word/document.xml')
  expect(xml).toContain(app.record.draftText)
  expect(xml).not.toContain('session_created')
  expect(app.fileSystem.writeFile.mock.calls[0][0]).not.toHaveProperty('encoding')
}

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('real Word export with a concise report and truthful fallback', () => {
  it('opens a genuine DOCX with its menu in DevTools, without invoking sharing stubs', async () => {
    const app = harness()
    app.wx.shareFileMessage.mockImplementation(() => {})
    const result = await exporter.exportReport(app.record, 'docx')
    expect(result.status).toBe('opened')
    expectWord(app, result)
    expect(app.wx.openDocument.mock.calls[0][0]).toMatchObject({ filePath: result.path, fileType: 'docx', showMenu: true })
    expect(app.wx.shareFileMessage).not.toHaveBeenCalled()
    expect(app.wx.saveFileToDisk).not.toHaveBeenCalled()
    expect(app.wx.setClipboardData).not.toHaveBeenCalled()
  })

  it.each(['ios', 'android', 'windows', 'mac'])('delivers Word as binary on %s', async platform => {
    const app = harness(platform)
    const result = await exporter.exportReport(app.record, 'docx')
    expect(result.status).toBe(['windows', 'mac'].includes(platform) ? 'saved' : 'shared')
    expectWord(app, result)
    expect(app.wx.openDocument).not.toHaveBeenCalled()
    expect(app.wx.setClipboardData).not.toHaveBeenCalled()
  })

  it('uses Word as the default file format', async () => {
    const app = harness()
    const result = await exporter.exportReport(app.record)
    expectWord(app, result)
  })

  it('falls back to native preview if sharing fails', async () => {
    const app = harness('ios')
    app.wx.shareFileMessage.mockImplementation(options => options.fail({ errMsg: 'share:fail unsupported' }))
    const result = await exporter.exportReport(app.record, 'docx')
    expect(result.status).toBe('opened')
    expectWord(app, result)
    expect(app.wx.openDocument).toHaveBeenCalledOnce()
    expect(app.wx.setClipboardData).not.toHaveBeenCalled()
  })

  it.each(['share', 'preview'])('does not copy anything after the user cancels %s', async destination => {
    const app = harness('ios')
    app.wx.shareFileMessage.mockImplementation(options => options.fail({ errMsg: destination === 'share' ? 'share:fail cancel' : 'share:fail unavailable' }))
    app.wx.openDocument.mockImplementation(options => options.fail({ errMsg: 'openDocument:fail cancel' }))
    const result = await exporter.exportReport(app.record, 'docx')
    expect(result.status).toBe('cancelled')
    expect(app.wx.setClipboardData).not.toHaveBeenCalled()
    if (destination === 'share') expect(app.wx.openDocument).not.toHaveBeenCalled()
  })

  it.each(['missing-preview', 'preview-fails', 'write-fails'])('clearly distinguishes a copied summary from an exported Word file after %s', async failure => {
    const app = harness()
    if (failure === 'missing-preview') delete app.wx.openDocument
    if (failure === 'preview-fails') app.wx.openDocument.mockImplementation(options => options.fail({ errMsg: 'openDocument:fail unsupported' }))
    if (failure === 'write-fails') app.fileSystem.writeFile.mockImplementation(options => options.fail({ errMsg: 'writeFile:fail no space' }))
    const result = await exporter.exportReport(app.record, 'docx')
    expect(result.status).toBe('copied')
    expect(result.wordUnavailable).toBe(true)
    expect(result.message).toMatch(/文字摘要/)
    expect(result.message).not.toMatch(/UTF-8|已分享|已保存|已导出/)
    expect(app.state.clipboard).toContain(app.record.draftText)
    expect(app.state.clipboard).not.toContain('session_created')
    expect(typeof app.wx.setClipboardData.mock.calls[0][0].data).toBe('string')
    expect(app.wx.shareFileMessage).not.toHaveBeenCalled()
  })

  it('settles a preview stub after eight seconds and copies only the summary', async () => {
    vi.useFakeTimers()
    const app = harness()
    app.wx.openDocument.mockImplementation(() => {})
    const pending = exporter.exportReport(app.record, 'docx')
    await vi.advanceTimersByTimeAsync(8000)
    const result = await pending
    expect(result.status).toBe('copied')
    expect(result.wordUnavailable).toBe(true)
    expect(app.state.clipboard).toContain(app.record.draftText)
  })

  it('does not overwrite clipboard while a phone sharing picker may still be active', async () => {
    vi.useFakeTimers()
    const app = harness('android')
    app.wx.shareFileMessage.mockImplementation(() => {})
    const pending = exporter.exportReport(app.record, 'docx')
    await vi.advanceTimersByTimeAsync(60000)
    const result = await pending
    expect(result.status).toBe('ready')
    expectWord(app, result)
    expect(app.wx.openDocument).not.toHaveBeenCalled()
    expect(app.wx.setClipboardData).not.toHaveBeenCalled()
  })

  it('copies a concise text report while JSON retains the full trace and platform drafts', async () => {
    const app = harness()
    app.record.platforms.xhs = '测试平台完整稿，仅留在完整记录。'
    app.record.events.push({ type: 'history-secret-marker', detail: { data: 'omitted-from-summary' } })
    const result = await exporter.copyReport(app.record, 'summary')
    expect(result.status).toBe('copied')
    expect(app.state.clipboard).not.toContain('history-secret-marker')
    expect(app.state.clipboard).not.toContain(app.record.platforms.xhs)
    expect(app.state.clipboard).toContain(app.record.draftText)
    expect(app.fileSystem.writeFile).not.toHaveBeenCalled()
    await exporter.exportReport(app.record, 'json')
    const full = JSON.parse(app.state.clipboard)
    expect(full.events.at(-1).type).toBe('history-secret-marker')
    expect(full.platforms.xhs).toBe(app.record.platforms.xhs)
  })
})
