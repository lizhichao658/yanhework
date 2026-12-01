import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const exporter = require('../miniprogram/utils/report-export')
const flow = require('../miniprogram/utils/review-workflow')

function session() {
  return flow.createSession({
    text: '【导出回归测试】手作糕点，欢迎品尝。',
    scene: 'other',
    analysis: { ok: true, violations: [] }
  })
}

function harness(platform = 'ios') {
  const files = new Map()
  const state = { clipboard: '' }
  const fileSystem = {
    writeFile: vi.fn(options => {
      files.set(options.filePath, options.data)
      options.success({ errMsg: 'writeFile:ok' })
    })
  }
  const wx = {
    env: { USER_DATA_PATH: '/local-test' },
    getDeviceInfo: vi.fn(() => ({ platform })),
    getSystemInfoSync: vi.fn(() => ({ platform })),
    canIUse: vi.fn(() => true),
    getFileSystemManager: vi.fn(() => fileSystem),
    setClipboardData: vi.fn(options => {
      state.clipboard = options.data
      options.success({ errMsg: 'setClipboardData:ok' })
    }),
    shareFileMessage: vi.fn(options => options.success({ errMsg: 'shareFileMessage:ok' })),
    saveFileToDisk: vi.fn(options => options.success({ errMsg: 'saveFileToDisk:ok' }))
  }
  vi.stubGlobal('wx', wx)
  return { wx, files, fileSystem, state }
}

function expectMessage(result) {
  expect(result).toHaveProperty('message')
  expect(result.message).toMatch(/[\u3400-\u9fff]/)
}

function expectReport(content, record, format) {
  if (format === 'json') {
    const data = JSON.parse(content)
    expect(data.originalText).toBe(record.originalText)
    expect(data.manualTasks).toEqual(record.manualTasks)
    expect(data.events).toEqual(record.events)
    expect(data.confirmed).toBe(false)
  } else {
    expect(content).toContain('# 言合审查报告')
    expect(content).toContain(record.originalText)
    expect(content).toContain('## 人工核验记录')
    expect(content).toContain(record.manualTasks[0].reasonCode)
    expect(content).toContain('## 操作留痕')
    expect(content).toContain('session_created')
  }
}

function observed(promise) {
  // Attach both handlers before advancing timers, avoiding unhandled rejections.
  return promise.then(value => ({ value }), error => ({ error }))
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('report export delivery across WeChat platforms, without network or paid API', () => {
  it.each(['md', 'json'])('copies a complete %s report in DevTools even when native sharing exists', async format => {
    const app = harness('devtools')
    app.wx.shareFileMessage.mockImplementation(() => {})
    const record = session()
    const result = await exporter.exportReport(record, format)
    expect(result.status).toBe('copied')
    expectMessage(result)
    expect(result.message).toContain('开发者工具')
    expect(app.wx.getFileSystemManager).not.toHaveBeenCalled()
    expect(app.wx.shareFileMessage).not.toHaveBeenCalled()
    expect(app.wx.saveFileToDisk).not.toHaveBeenCalled()
    expectReport(app.state.clipboard, record, format)
    expect(result.fileName).toMatch(new RegExp('\\.' + format + '$'))
  })

  it.each(['missing', 'throws'])('detects DevTools using the legacy system API when device info %s', async mode => {
    const app = harness('devtools')
    if (mode === 'missing') delete app.wx.getDeviceInfo
    else app.wx.getDeviceInfo.mockImplementation(() => { throw new Error('device info unsupported') })
    const result = await exporter.exportReport(session(), 'md')
    expect(result.status).toBe('copied')
    expect(app.wx.getSystemInfoSync).toHaveBeenCalled()
    expect(app.wx.shareFileMessage).not.toHaveBeenCalled()
    expect(app.fileSystem.writeFile).not.toHaveBeenCalled()
  })

  it.each(['md', 'json'])('writes the current %s report before sharing it on a phone', async format => {
    const app = harness('android')
    const record = session()
    const result = await exporter.exportReport(record, format)
    expect(result.status).toBe('shared')
    expectMessage(result)
    expect(result.path).toMatch(/^\/local-test\//)
    expect(result.fileName).toMatch(new RegExp('\\.' + format + '$'))
    expect(result.path.endsWith('/' + result.fileName)).toBe(true)
    expectReport(app.files.get(result.path), record, format)
    expect(app.fileSystem.writeFile.mock.calls[0][0].encoding).toBe('utf8')
    const shareOptions = app.wx.shareFileMessage.mock.calls[0][0]
    expect(shareOptions.filePath).toBe(result.path)
    expect(shareOptions.fileName).toBe(result.fileName)
    expect(app.wx.saveFileToDisk).not.toHaveBeenCalled()
    expect(app.wx.setClipboardData).not.toHaveBeenCalled()
  })

  it.each(['windows', 'mac'])('prefers saving to user disk on %s', async platform => {
    const app = harness(platform)
    const result = await exporter.exportReport(session(), 'md')
    expect(result.status).toBe('saved')
    expectMessage(result)
    expect(app.wx.saveFileToDisk).toHaveBeenCalledTimes(1)
    expect(app.wx.saveFileToDisk.mock.calls[0][0].filePath).toBe(result.path)
    expect(app.files.has(result.path)).toBe(true)
    expect(app.wx.shareFileMessage).not.toHaveBeenCalled()
    expect(app.wx.setClipboardData).not.toHaveBeenCalled()
  })

  it('copies the report when delivery APIs are absent', async () => {
    const app = harness()
    delete app.wx.shareFileMessage
    delete app.wx.saveFileToDisk
    const record = session()
    const result = await exporter.exportReport(record, 'md')
    expect(result.status).toBe('copied')
    expectMessage(result)
    expectReport(app.state.clipboard, record, 'md')
  })

  it('respects a negative capability result even if a share function is present', async () => {
    const app = harness()
    app.wx.canIUse.mockReturnValue(false)
    const result = await exporter.exportReport(session(), 'json')
    expect(result.status).toBe('copied')
    expect(app.wx.shareFileMessage).not.toHaveBeenCalled()
    expect(app.wx.saveFileToDisk).not.toHaveBeenCalled()
    expectMessage(result)
  })

  it.each(['write-fail', 'write-throw', 'manager-throw', 'share-fail', 'share-throw'])('keeps report content available after %s', async failure => {
    const app = harness()
    if (failure === 'write-fail') app.fileSystem.writeFile.mockImplementation(options => options.fail({ errMsg: 'writeFile:fail no space' }))
    if (failure === 'write-throw') app.fileSystem.writeFile.mockImplementation(() => { throw new Error('write unsupported') })
    if (failure === 'manager-throw') app.wx.getFileSystemManager.mockImplementation(() => { throw new Error('filesystem unsupported') })
    if (failure === 'share-fail') app.wx.shareFileMessage.mockImplementation(options => options.fail({ errMsg: 'shareFileMessage:fail not supported' }))
    if (failure === 'share-throw') app.wx.shareFileMessage.mockImplementation(() => { throw new Error('native bridge unsupported') })
    const record = session()
    const result = await exporter.exportReport(record, 'md')
    expect(result.status).toBe('copied')
    expectMessage(result)
    expectReport(app.state.clipboard, record, 'md')
  })

  it.each(['fail', 'throw'])('copies the report after desktop saving reports %s', async failure => {
    const app = harness('windows')
    app.wx.saveFileToDisk.mockImplementation(options => {
      if (failure === 'throw') throw new Error('save bridge unavailable')
      options.fail({ errMsg: 'saveFileToDisk:fail permission denied' })
    })
    const record = session()
    const result = await exporter.exportReport(record, 'json')
    expect(result.status).toBe('copied')
    expectMessage(result)
    expectReport(app.state.clipboard, record, 'json')
  })

  it.each(['share', 'save'])('treats user cancellation of %s as cancellation, without clipboard side effects', async destination => {
    const app = harness(destination === 'save' ? 'windows' : 'ios')
    const api = destination === 'save' ? app.wx.saveFileToDisk : app.wx.shareFileMessage
    api.mockImplementation(options => options.fail({ errMsg: destination + ':fail cancel' }))
    const result = await exporter.exportReport(session(), 'md')
    expect(result.status).toBe('cancelled')
    expectMessage(result)
    expect(app.files.has(result.path)).toBe(true)
    expect(app.wx.setClipboardData).not.toHaveBeenCalled()
  })

  it.each(['md', 'json'])('explicit copy delivers complete %s content without using the file APIs', async format => {
    const app = harness()
    const record = session()
    const result = await exporter.copyReport(record, format)
    expect(result.status).toBe('copied')
    expectMessage(result)
    expectReport(app.state.clipboard, record, format)
    expect(app.wx.getFileSystemManager).not.toHaveBeenCalled()
    expect(app.wx.shareFileMessage).not.toHaveBeenCalled()
    expect(app.wx.saveFileToDisk).not.toHaveBeenCalled()
  })

  it.each(['fail', 'throw'])('reports clipboard %s without falsely claiming successful export', async failure => {
    const app = harness('devtools')
    app.wx.setClipboardData.mockImplementation(options => {
      if (failure === 'throw') throw new Error('clipboard bridge unavailable')
      options.fail({ errMsg: 'setClipboardData:fail denied' })
    })
    const result = await observed(exporter.exportReport(session(), 'md'))
    expect(result.error).toBeTruthy()
    expect(result.error.message).toMatch(/[\u3400-\u9fff]/)
  })

  it('settles a file write without callbacks within eight seconds', async () => {
    vi.useFakeTimers()
    const app = harness()
    app.fileSystem.writeFile.mockImplementation(() => {})
    let settled = false
    const pending = observed(exporter.exportReport(session(), 'md')).then(result => { settled = true; return result })
    await vi.advanceTimersByTimeAsync(8000)
    expect(settled).toBe(true)
    const result = await pending
    if (result.error) expect(result.error.message).toMatch(/[\u3400-\u9fff]/)
    else {
      expect(result.value.status).toBe('copied')
      expectMessage(result.value)
      expect(app.state.clipboard).toContain('导出回归测试')
    }
    expect(app.wx.shareFileMessage).not.toHaveBeenCalled()
  })

  it('rejects a clipboard call without callbacks within eight seconds', async () => {
    vi.useFakeTimers()
    const app = harness('devtools')
    app.wx.setClipboardData.mockImplementation(() => {})
    let settled = false
    const pending = observed(exporter.exportReport(session(), 'md')).then(result => { settled = true; return result })
    await vi.advanceTimersByTimeAsync(8000)
    expect(settled).toBe(true)
    const result = await pending
    expect(result.error).toBeTruthy()
    expect(result.error.message).toMatch(/[\u3400-\u9fff]/)
  })

  it('does not start a late share after a timed out file write already fell back to copying', async () => {
    vi.useFakeTimers()
    const app = harness()
    let callback
    app.fileSystem.writeFile.mockImplementation(options => { callback = options })
    const pending = exporter.exportReport(session(), 'md')
    await vi.advanceTimersByTimeAsync(8000)
    expect((await pending).status).toBe('copied')
    callback.success({ errMsg: 'writeFile:ok delayed callback' })
    await Promise.resolve()
    expect(app.wx.shareFileMessage).not.toHaveBeenCalled()
    expect(app.wx.setClipboardData).toHaveBeenCalledTimes(1)
  })

  it.each(['share', 'save'])('preserves the written file when a %s dialog does not return within sixty seconds', async destination => {
    vi.useFakeTimers()
    const app = harness(destination === 'save' ? 'mac' : 'android')
    const api = destination === 'save' ? app.wx.saveFileToDisk : app.wx.shareFileMessage
    let callback
    api.mockImplementation(options => { callback = options })
    let settled = false
    const pending = exporter.exportReport(session(), 'md').then(result => { settled = true; return result })
    await vi.advanceTimersByTimeAsync(59000)
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(1000)
    expect(settled).toBe(true)
    const result = await pending
    expect(result.status).toBe('ready')
    expectMessage(result)
    expect(app.files.has(result.path)).toBe(true)
    expect(app.wx.setClipboardData).not.toHaveBeenCalled()
    // A late native failure must not silently overwrite the user's clipboard.
    callback.fail({ errMsg: destination + ':fail delayed bridge response' })
    await Promise.resolve()
    expect(app.wx.setClipboardData).not.toHaveBeenCalled()
  })
})
