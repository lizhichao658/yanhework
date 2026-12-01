import { describe, it, expect, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'

const root = path.resolve('miniprogram')
const key = 'yanhe.client.config.v2'
const env = 'cloud1-d2gbs3fy2a2f716a3'

function harness(stored) {
  const storage = new Map(stored === undefined ? [] : [[key, stored]])
  const state = { health: vi.fn(async () => ({ ready: true, configured: true, allowed: true })), switched: '' }
  const wx = {
    getStorageSync: name => storage.has(name) ? storage.get(name) : '',
    setStorageSync: (name, value) => storage.set(name, JSON.parse(JSON.stringify(value))),
    showToast() {}, switchTab(value) { state.switched = value.url }
  }
  const module = { exports: {} }
  vm.runInNewContext(fs.readFileSync(path.join(root, 'utils/client-config.js'), 'utf8'), { module, wx })
  const config = module.exports
  const motionModule = { exports: {} }
  vm.runInNewContext(fs.readFileSync(path.join(root, 'utils/ink-motion.js'), 'utf8'), { module: motionModule, wx, setTimeout, clearTimeout })
  let definition
  vm.runInNewContext(fs.readFileSync(path.join(root, 'pages/about/index.js'), 'utf8'), {
    Page(value) { definition = value }, wx,
    require(value) {
      if (value.endsWith('client-config')) return config
      if (value.endsWith('engine-instance')) return { DICTIONARY_VERSION: 'synthetic-test-only' }
      if (value.endsWith('ai-client')) return { health: () => state.health() }
      if (value.endsWith('ink-motion')) return motionModule.exports
      throw new Error('Unexpected module: ' + value)
    }
  })
  const page = { ...definition, data: JSON.parse(JSON.stringify(definition.data)), setData(value) { Object.assign(this.data, value) } }
  if (page.onLoad) page.onLoad()
  return { config, page, state, storage }
}

describe('first-use service settings, synthetic health only and no network', () => {
  it('opens a new installation with the preset cloud environment without submitting or testing automatically', () => {
    const app = harness()
    app.page.onShow()
    expect(app.config.getConfig()).toMatchObject({ mode: 'cloud', cloudEnvId: env })
    expect(app.page.data).toMatchObject({ mode: 'cloud', modeIndex: 1, showAdvanced: false, connectionState: 'idle' })
    app.page.toggleAdvanced()
    expect(app.page.data.showAdvanced).toBe(true)
    app.page.openReview()
    expect(app.state.switched).toBe('/pages/check/index')
    expect(app.state.health).not.toHaveBeenCalled()
    expect(app.storage.size).toBe(0)
  })

  it('preserves explicit custom HTTP settings and migrates legacy saved addresses as HTTP', () => {
    for (const stored of [
      { mode: 'local', baseUrl: 'https://synthetic.example', reviewer: '测试核验人', accessToken: 'synthetic-service-token' },
      { baseUrl: 'https://synthetic.example', reviewer: '测试核验人', accessToken: 'synthetic-service-token' }
    ]) {
      const app = harness(stored)
      app.page.onShow()
      expect(app.config.getConfig()).toMatchObject({ mode: 'local', baseUrl: stored.baseUrl, reviewer: stored.reviewer, accessToken: stored.accessToken })
      expect(app.page.data.modeIndex).toBe(0)
      expect(app.state.health).not.toHaveBeenCalled()
    }
  })

  it('never displays a paused cloud service as ready merely because configured is true', async () => {
    const app = harness()
    app.page.onShow()
    app.state.health.mockResolvedValue({ configured: true, ready: false, allowed: true, message: '合成暂停状态' })
    await app.page.testConnection()
    expect(app.page.data).toMatchObject({ connectionState: 'unavailable', busy: false, serviceLabel: '已连接 · 云审核暂不可用', allowlistHint: '合成暂停状态' })
  })

  it('keeps an unapproved user unavailable and leaves its identity out of local settings', async () => {
    const app = harness()
    app.page.onShow()
    app.state.health.mockResolvedValue({ configured: true, ready: true, allowed: false, callerId: 'synthetic-unapproved-caller' })
    await app.page.testConnection()
    expect(app.page.data).toMatchObject({ connectionState: 'unavailable', callerId: 'synthetic-unapproved-caller', serviceLabel: '已连接 · 当前用户尚未获准审核' })
    expect(JSON.stringify([...app.storage.values()])).not.toContain('synthetic-unapproved-caller')
    app.page.onModeChange({ detail: { value: '0' } })
    expect(app.page.data.callerId).toBe('')
  })

  it('does not restore a previous health result after the user changes the target service', async () => {
    const app = harness()
    app.page.onShow()
    let resolveHealth
    app.state.health.mockImplementation(() => new Promise(resolve => { resolveHealth = resolve }))
    const pending = app.page.testConnection()
    expect(app.page.data.busy).toBe(true)
    app.page.onModeChange({ detail: { value: '0' } })
    resolveHealth({ configured: true, ready: true, allowed: true, callerId: 'old-service-caller' })
    await pending
    expect(app.page.data).toMatchObject({ mode: 'local', connectionState: 'idle', callerId: '', health: null, busy: false })
  })

  it('keeps HTTP URL and independent service token editable in advanced settings', async () => {
    const app = harness()
    app.page.onShow(); app.page.toggleAdvanced(); app.page.onModeChange({ detail: { value: '0' } })
    for (const [field, value] of Object.entries({ baseUrl: 'https://synthetic.example', accessToken: 'synthetic-token', reviewer: '合成测试人员' })) {
      app.page.onConfigInput({ currentTarget: { dataset: { field } }, detail: { value } })
    }
    expect(app.page.saveConfig()).toBe(true)
    expect(app.storage.get(key)).toMatchObject({ mode: 'local', baseUrl: 'https://synthetic.example', accessToken: 'synthetic-token', reviewer: '合成测试人员' })
    expect(app.state.health).not.toHaveBeenCalled()
  })
})
