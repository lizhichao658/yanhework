import { describe, it, expect, afterEach, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { createRequire } from 'node:module'

const root = path.resolve('miniprogram')
const nodeRequire = createRequire(path.join(root, 'app.js'))
function appHarness() {
  const storage = new Map()
  storage.set('yanhe.client.config.v2', { mode: 'local', baseUrl: 'http://127.0.0.1:8009', cloudEnvId: 'cloud1-d2gbs3fy2a2f716a3' })
  const state = { fail: false, result: null, requestHeaders: null, clipboard: '', toasts: [], writes: [] }
  const wx = {
    env: { USER_DATA_PATH: '/local-test' },
    getStorageSync: key => storage.has(key) ? JSON.parse(JSON.stringify(storage.get(key))) : '',
    setStorageSync: (key, value) => storage.set(key, JSON.parse(JSON.stringify(value))),
    removeStorageSync: key => storage.delete(key),
    request: options => {
      state.requestHeaders = options.header
      if (options.method === 'GET') options.success({ statusCode: 200, data: { ok: true, configured: false } })
      else if (state.fail) options.success({ statusCode: 503, data: { ok: false, error: { code: 'MODEL_NOT_CONFIGURED', message: '未配置普通按量 API' } } })
      else options.success({ statusCode: 200, data: { ok: true, result: state.result } })
    },
    showToast: options => state.toasts.push(options),
    showModal: options => options.success && options.success({ confirm: true, content: '已对照原件完成核验，范围及依据已记录。' }),
    showActionSheet: options => options.success({ tapIndex: 0 }),
    switchTab() {},
    setClipboardData: options => { state.clipboard = options.data; if (options.success) options.success() },
    getFileSystemManager: () => ({ getFileInfo: options => options.success({ size: 100 }), readFile: options => options.success({ data: 'QUJD' }), writeFile: options => { state.writes.push(options); options.success() } })
  }
  vi.stubGlobal('wx', wx)
  const loadPage = relative => {
    let definition
    const file = path.join(root, relative)
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), { Page: value => { definition = value }, wx, require: createRequire(file), setTimeout, clearTimeout, console }, { filename: file })
    const page = { ...definition, data: JSON.parse(JSON.stringify(definition.data)), setData(value) { Object.assign(this.data, value) } }
    if (page.onLoad) page.onLoad()
    return page
  }
  return { wx, storage, state, loadPage, store: nodeRequire('./utils/case-store'), flow: nodeRequire('./utils/review-workflow') }
}
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })
const ev = dataset => ({ currentTarget: { dataset } })
const goodResult = extra => ({ model: 'synthetic-test-model', promptVersion: 'test-only', extractedText: '', summary: '合成响应用于测试，不是真实模型审核', coverage: 'completed_for_declared_scope', findings: [], manualChecks: [], suggestions: [], platforms: { xhs: '', douyin: '', wechat: '' }, ...extra })

describe('review presentation preserves the underlying obligations', () => {
  it('applies the local reduced-motion preference across tabs without changing service settings', () => {
    const app=appHarness(); const page=app.loadPage('pages/check/index.js'); const before=app.storage.get('yanhe.client.config.v2')
    const settings=app.loadPage('pages/about/index.js'); settings.onShow()
    settings.onMotionPreference({detail:{value:true}})
    page.onShow()
    expect(page.data.reducedMotion).toBe(true)
    const cases=app.loadPage('pages/cases/index.js'); cases.onShow()
    expect(cases.data.reducedMotion).toBe(true)
    expect(app.storage.get('yanhe.client.config.v2')).toEqual(before)
    page.onUnload(); settings.onUnload(); cases.onUnload()
  })

  it('keeps decorative taps and scrolling separate from review data and uploads', () => {
    const app=appHarness(); const page=app.loadPage('pages/check/index.js')
    page.onTextInput({detail:{value:'保留的当前文字稿'}}); page.runLocal()
    const before=app.flow.toJSON(page._session)
    app.wx.request=vi.fn(); page.playInkKite(); page.onPageScroll({scrollTop:500})
    expect(page.data.kiteActive).toBe(true)
    expect(app.flow.toJSON(page._session)).toBe(before)
    expect(app.wx.request).not.toHaveBeenCalled()
    page.onHide(); expect(page.data.kiteActive).toBe(false); page.onUnload()
  })

  function imageSession(app, extra = {}) {
    const initial = app.flow.createSession({ text: '', scene: 'feiyi', asset: { type: 'image', name: '合成图片.png', path: '/synthetic.png', size: 100 }, analysis: { ok: true, violations: [] } })
    return app.flow.attachProvider(initial, goodResult({ coverage: 'partial', extractedText: 'AI识别参考文字', ...extra }))
  }

  it('folds only display groups without changing tasks, confirmation or the exported session', () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    page.renderSession(imageSession(app))
    const before = app.flow.toJSON(page._session)
    const pending = page.data.status.pendingCount
    expect(page.data.coverageTasks.length).toBeGreaterThan(0)
    expect(page.data.coverageTasks.every(item => item.source === 'coverage')).toBe(true)
    page.toggleCoverageTasks(); page.toggleCoverageTasks(); page.toggleResolvedTasks()
    expect(app.flow.toJSON(page._session)).toBe(before)
    expect(page.data.status.pendingCount).toBe(pending)
    expect(page.data.status.canConfirm).toBe(false)
    expect(page.data.priorityTasks.length + page.data.coverageTasks.length + page.data.resolvedTasks.length).toBe(page.data.manualTasks.length)
  })

  it('keeps unknown model checks and model checks with a familiar code in the visible priority group', () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    page.renderSession(imageSession(app, { manualChecks: [
      { reasonCode: 'UNRECOGNIZED_FINE_PRINT', title: '底部价格看不清', reason: '合成输入中缺少可读文字', action: '对照原图补充价格条件' },
      { reasonCode: 'IMAGE_RECOGNITION_CHECK', title: '模型指出的具体遮挡', reason: '合成输入存在遮挡', action: '核对遮挡处信息' }
    ] }))
    expect(page.data.priorityTasks.some(item => item.title === '底部价格看不清')).toBe(true)
    expect(page.data.priorityTasks.some(item => item.title === '模型指出的具体遮挡')).toBe(true)
    expect(page.data.showCoverageTasks).toBe(false)
  })

  it('retains completed task evidence in the separate history group', () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    let session = imageSession(app)
    const task = session.manualTasks.find(item => item.source === 'coverage' && item.status === 'pending' && item.reasonCode === 'IMAGE_RECOGNITION_CHECK')
    session = app.flow.decideTask(session, task.id, { decision: 'no_issue_found', reviewer: '合成测试复核人', note: '合成测试已逐字对照示例原图，未发现识别差异。' })
    page.renderSession(session)
    expect(page.data.resolvedTasks.find(item => item.id === task.id).note).toContain('逐字对照')
    expect(page.data.coverageTasks.some(item => item.id === task.id)).toBe(false)
    expect(app.flow.toJSON(page._session)).toContain('合成测试复核人')
  })

  it('edits the current draft without changing the read-only extraction', () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    page.renderSession(imageSession(app))
    page.onTextInput({ detail: { value: '由测试人员修改后的文字稿' } }); page.commitDraft()
    expect(page.data.text).toBe('由测试人员修改后的文字稿')
    expect(page.data.extractedText).toBe('AI识别参考文字')
    expect(page.data.sourceText).toBe('AI识别参考文字')
    expect(page.data.status.canConfirm).toBe(false)
    expect(page.data.nextStep.title).toContain('复检')
  })

  it('clears disclosure and platform selection when switching media or opening another case', () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    page.renderSession(imageSession(app)); page.toggleSource(); page.toggleCoverage(); page.toggleAnnotations(); page.selectPlatform(ev({ key:'douyin' }))
    page.selectModality(ev({ type:'video' }))
    for (const key of ['showSource','showCoverage','showAnnotations','showResolvedTasks','showCoverageTasks']) expect(page.data[key]).toBe(false)
    expect(page.data.selectedPlatform).toBe('xhs')
    expect(page.data.extractedText).toBe('')
    const saved = app.flow.createSession({ text:'另一个已保存案例', scene:'other', analysis:{ok:true,violations:[]} })
    app.store.save(saved); app.store.open(saved.id)
    page.setData({ showSource:true, showCoverage:true, showAnnotations:true }); page.onShow()
    expect(page.data.session.id).toBe(saved.id)
    expect(page.data.showSource).toBe(false)
    expect(page.data.showCoverage).toBe(false)
    expect(page.data.showAnnotations).toBe(false)
  })

  it.each([
    [{ allowed:false, ready:false, configured:true, message:'测试账号尚未获准' }, '尚未获准'],
    [{ allowed:true, ready:false, configured:true, message:'云端审核尚未启用' }, '尚未就绪'],
    [{ allowed:true, ready:true, configured:true, message:'' }, '已就绪']
  ])('shows cloud permission and readiness rather than relying on configured: %j', async (health, expected) => {
    const app = appHarness(); app.storage.set('yanhe.client.config.v2',{mode:'cloud',cloudEnvId:'test-env'})
    app.wx.cloud = { init(){}, callFunction(options){ options.success({result:{ok:true,...health}}) } }
    const page = app.loadPage('pages/check/index.js'); await page.checkHealth()
    expect(page.data.serviceLabel).toContain(expected)
    expect(page.data.serviceHint).toBe(health.ready ? '' : health.message)
    expect(page.data.serviceState).toBe(health.ready ? 'ready' : 'waiting')
  })

  it('does not let a late cloud health response overwrite a newer local connection', async () => {
    const app = appHarness(); app.storage.set('yanhe.client.config.v2',{mode:'cloud',cloudEnvId:'test-env'})
    let pending
    app.wx.cloud = { init(){}, callFunction(options){ pending=options } }
    const page = app.loadPage('pages/check/index.js'); const oldRequest=page.checkHealth()
    app.storage.set('yanhe.client.config.v2',{mode:'local',baseUrl:'http://127.0.0.1:8009'})
    app.wx.request=options=>options.success({statusCode:200,data:{ok:true,configured:true}})
    await page.checkHealth()
    pending.success({result:{ok:true,allowed:true,ready:false,message:'旧云端暂停结果'}})
    await oldRequest
    expect(page.data.serviceLabel).toBe('审核服务已配置')
    expect(page.data.serviceState).toBe('ready')
    expect(page.data.serviceHint).toBe('')
  })

  it('ignores a response when its configured target changed without a new health check', async () => {
    const app = appHarness(); let pending
    app.wx.request=options=>{ pending=options }
    const page=app.loadPage('pages/check/index.js'); const request=page.checkHealth()
    app.storage.set('yanhe.client.config.v2',{mode:'local',baseUrl:'https://different.example.invalid'})
    pending.success({statusCode:200,data:{ok:true,configured:true}})
    await request
    expect(page.data.health).toBeNull()
    expect(page.data.serviceState).toBe('unknown')
  })

  it('shows relevant coverage in plain language without suggesting complete duration coverage', () => {
    const app=appHarness(); const page=app.loadPage('pages/check/index.js')
    const session=imageSession(app)
    session.coverageDetails={visual:'model_reviewed',audio:'not_applicable',fullDuration:false,sampled:false,fps:null,note:'图片小字仍需核验'}
    page.renderSession(session)
    expect(page.data.coverageItems.find(item=>item.key==='visual').value).toContain('仍需对照原件')
    expect(page.data.coverageItems.some(item=>['fullDuration','sampled','fps'].includes(item.key))).toBe(false)
    session.modality='video'; session.coverageDetails={visual:'sampled',fullDuration:false,sampled:true,fps:1}
    page.renderSession(session)
    expect(page.data.coverageItems.find(item=>item.key==='fullDuration').value).toBe('尚未确认完整覆盖')
    expect(page.data.coverageItems.find(item=>item.key==='fps').value).toContain('不代表全片覆盖')
  })
})

describe('native page integration with wx stub, no network or paid API', () => {
  it('shows a manual baseline after local checking and preserves it when a service fails', async () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    page.onTextInput({ detail: { value: '手作糕点欢迎品尝' } }); page.runLocal()
    expect(page.data.status.canConfirm).toBe(false)
    expect(page.data.manualTasks.some(item => item.reasonCode === 'AI_NOT_RUN')).toBe(true)
    app.state.fail = true
    await page.runAI()
    expect(page.data.session.provider.status).toBe('failed')
    expect(page.data.status.canConfirm).toBe(false)
    expect(page.data.manualTasks.some(item => item.reasonCode === 'AI_SERVICE_FAILED')).toBe(true)
  })
  it('does not let pending input edits retain a previous manual confirmation', async () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    app.state.result = goodResult()
    page.onTextInput({ detail: { value: '手作糕点欢迎品尝' } }); await page.runAI()
    for (const task of page.data.manualTasks.filter(item => item.pending)) page.decideTask(ev({ id: task.id }))
    page.confirmSession()
    expect(page.data.session.confirmed).toBe(true)
    page.onTextInput({ detail: { value: '改过的当前稿' } })
    expect(page.data.session.confirmed).toBe(false)
    expect(page.data.status.canConfirm).toBe(false)
    page.saveCase()
    expect(app.store.list()[0].confirmed).toBe(false)
  })
  it('saves and reopens a case with decisions and copies a nonempty review summary', async () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    page.onTextInput({ detail: { value: '全国销量第一，欢迎购买' } }); page.runLocal(); page.saveCase()
    const saved = app.store.list()[0]
    expect(saved.manualTasks.length).toBeGreaterThan(0)
    app.store.open(saved.id)
    const reopened = app.loadPage('pages/check/index.js'); reopened.onShow(); await reopened.copyReport()
    expect(reopened.data.session.id).toBe(saved.id)
    expect(app.state.clipboard).toContain('人工核验')
    expect(app.state.clipboard).toContain('全国销量第一')
  })
  it('does not let malformed stored records crash the case list', () => {
    const app = appHarness()
    app.storage.set('yanhe.cases.v2', [{ id: 'broken', manualTasks: null }])
    const page = app.loadPage('pages/cases/index.js')
    expect(() => page.onShow()).not.toThrow()
    expect(page.data.items).toEqual([])
    expect(page.data.errorMsg).toMatch(/损坏|忽略/)
  })
  it('transmits only the independent service token, with no model credentials in client config', async () => {
    const app = appHarness()
    nodeRequire('./utils/client-config').saveConfig({ mode: 'local', baseUrl: 'http://127.0.0.1:8009', reviewer: '测试人', accessToken: 'independent-local-service-token' })
    await nodeRequire('./utils/ai-client').health()
    expect(app.state.requestHeaders['x-yanhe-token']).toBe('independent-local-service-token')
    expect(app.state.requestHeaders.Authorization).toBeUndefined()
  })
  it('runs separate platform rules when AI returns a risky platform draft', async () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    app.state.result = goodResult({ platforms: { xhs: '全国销量第一，欢迎购买', douyin: '', wechat: '' } })
    page.onTextInput({ detail: { value: '手作糕点欢迎品尝' } }); await page.runAI()
    expect(page.data.session.findings.some(item => item.source === 'platform_rule' && item.platformKey === 'xhs' && !item.stale)).toBe(true)
    expect(page.data.status.canConfirm).toBe(false)
  })
  it('shows law articles retrieved for rule hits, without touching task state', () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    const initial = app.flow.createSession({ text: '', scene: 'feiyi', asset: { type: 'image', name: '合成图片.png', path: '/synthetic.png', size: 100 }, analysis: { ok: true, violations: [] } })
    const session = app.flow.attachProvider(initial, goodResult({ coverage: 'partial', extractedText: 'AI识别参考文字', lawContext: { version: '2026-12-01', requested: 1, articles: [
      { law: '反不正当竞争法', lawName: '中华人民共和国反不正当竞争法', article: '第九条', version: '2025年修订', effectiveDate: '2025-10-15', sourceUrl: 'https://example.gov.cn/law', text: '合成法条原文' }
    ] } }))
    const before = app.flow.toJSON(session)
    page.renderSession(session)
    expect(page.data.lawArticles).toHaveLength(1)
    expect(page.data.lawArticles[0].lawName).toContain('反不正当竞争法')
    expect(page.data.lawArticles[0].metaText).toContain('2025年修订')
    expect(app.flow.toJSON(page._session)).toBe(before)
  })

  it('exposes an explicit AIGC marker for AI generated drafts and platform copies', async () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    app.state.result = goodResult({ rewrittenText: 'AI 整稿改写示例', platforms: { xhs: 'AI 平台稿', douyin: '', wechat: '' } })
    page.onTextInput({ detail: { value: '手作糕点欢迎品尝' } }); await page.runAI()
    expect(page.data.aiDraft).toBe(true)
    expect(page.data.aiModel).toBe('synthetic-test-model')
    expect(page.data.platforms.find(item => item.key === 'xhs').aiGenerated).toBe(true)
    expect(page.data.platforms.find(item => item.key === 'douyin').aiGenerated).toBe(false)
  })
  it('does not show the AIGC marker before an AI review completes', () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    page.onTextInput({ detail: { value: '只有本地初筛的文稿' } })
    page.runLocal()
    expect(page.data.aiDraft).toBe(false)
  })
  it('does not let a late response from case A overwrite an opened case B', async () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    let pending
    app.wx.request = options => { if (options.method === 'GET') options.success({ statusCode: 200, data: { ok: true, configured: false } }); else pending = options }
    page.onTextInput({ detail: { value: '正在请求的文稿A' } })
    const request = page.runAI()
    await Promise.resolve(); await Promise.resolve()
    expect(pending).toBeTruthy()
    const other = app.flow.createSession({ text: '历史文稿B', scene: 'feiyi', analysis: { ok: true, violations: [] } })
    app.store.save(other); app.store.open(other.id); page.onShow()
    pending.success({ statusCode: 200, data: { ok: true, result: goodResult() } })
    await request
    expect(page.data.session.id).toBe(other.id)
    expect(page.data.text).toBe('历史文稿B')
    expect(page.data.busy).toBe(false)
  })
  it('creates a manual task if selected media metadata cannot be read', async () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    app.wx.getFileSystemManager = () => ({ getFileInfo: options => options.fail({ errMsg: 'test metadata error' }) })
    page.selectModality(ev({ type: 'image' }))
    await page.acceptAsset({ type: 'image', name: '已选图片.png', path: '/missing.png' })
    expect(page.data.session.provider.status).toBe('failed')
    expect(page.data.session.asset.name).toBe('已选图片.png')
    expect(page.data.status.pendingCount).toBeGreaterThan(0)
    expect(page.data.status.canConfirm).toBe(false)
  })
})

describe('video selection compatibility and recovery', () => {
  it('selects a computer video in DevTools without the album or nonresponding metadata API', async () => {
    const app = appHarness()
    app.wx.getDeviceInfo = () => ({ platform: 'devtools' })
    app.wx.chooseMedia = vi.fn()
    app.wx.getVideoInfo = vi.fn()
    app.wx.chooseMessageFile = vi.fn(options => options.success({ tempFiles: [{ path: '/tmp/clip.mp4', name: '测试视频.mp4', size: 123456 }] }))
    const page = app.loadPage('pages/check/index.js'); page.selectModality(ev({ type: 'video' })); page.chooseAsset()
    await vi.waitFor(() => expect(page.data.busy).toBe(false))
    expect(app.wx.chooseMessageFile).toHaveBeenCalledWith(expect.objectContaining({ count: 1, type: 'video' }))
    expect(app.wx.chooseMedia).not.toHaveBeenCalled()
    expect(app.wx.getVideoInfo).not.toHaveBeenCalled()
    expect(page.data.asset).toMatchObject({ type: 'video', path: '/tmp/clip.mp4', name: '测试视频.mp4', size: 123456, duration: null, mimeType: 'video/mp4' })
    expect(page.data.asset.durationLabel).toMatch(/待服务端验证/)
    expect(page.data.errorMsg).toBe('')
  })

  it('detects older DevTools and accepts a path-only MOV result', async () => {
    const app = appHarness()
    app.wx.getSystemInfoSync = () => ({ platform: 'devtools' })
    app.wx.chooseMessageFile = options => options.success({ tempFiles: [{ path: 'C:\\clips\\sample.MOV', size: 4096 }] })
    const page = app.loadPage('pages/check/index.js'); page.selectModality(ev({ type: 'video' })); page.chooseAsset()
    await vi.waitFor(() => expect(page.data.asset).toBeTruthy())
    expect(page.data.isDevtools).toBe(true)
    expect(page.data.asset).toMatchObject({ name: 'sample.MOV', mimeType: 'video/quicktime', size: 4096 })
  })

  it('keeps the phone album flow and never replaces byte size with video-info kB', async () => {
    const app = appHarness()
    app.wx.getDeviceInfo = () => ({ platform: 'ios' })
    app.wx.chooseMedia = vi.fn(options => options.success({ tempFiles: [{ tempFilePath: '/tmp/phone.mp4', size: 204800 }] }))
    app.wx.getVideoInfo = options => options.success({ duration: 18, size: 200 })
    const page = app.loadPage('pages/check/index.js'); page.selectModality(ev({ type: 'video' })); page.chooseAsset()
    await vi.waitFor(() => expect(page.data.busy).toBe(false))
    expect(app.wx.chooseMedia).toHaveBeenCalledWith(expect.objectContaining({ mediaType: ['video'], sourceType: ['album', 'camera'] }))
    expect(page.data.asset).toMatchObject({ size: 204800, duration: 18, durationLabel: '18 秒' })
  })

  it('offers a phone chat-video alternative with the correct video category', async () => {
    const app = appHarness()
    app.wx.chooseMessageFile = vi.fn(options => options.success({ tempFiles: [{ path: '/tmp/chat.mp4', name: '聊天视频.mp4', size: 1024, duration: 9 }] }))
    const page = app.loadPage('pages/check/index.js'); page.selectModality(ev({ type: 'video' })); page.chooseVideoFile()
    await vi.waitFor(() => expect(page.data.asset).toBeTruthy())
    expect(app.wx.chooseMessageFile).toHaveBeenCalledWith(expect.objectContaining({ type: 'video' }))
    expect(page.data.asset).toMatchObject({ name: '聊天视频.mp4', duration: 9 })
  })

  it.each(['/tmp/opaque.tmp', '/tmp/opaque'])('keeps an opaque album path while supplying a usable video name', async filePath => {
    const app = appHarness()
    app.wx.chooseMedia = options => options.success({ tempFiles: [{ tempFilePath: filePath, size: 131072, duration: 12 }] })
    const page = app.loadPage('pages/check/index.js'); page.selectModality(ev({ type: 'video' })); page.chooseAsset()
    await vi.waitFor(() => expect(page.data.asset).toBeTruthy())
    expect(page.data.asset).toMatchObject({ path: filePath, name: '视频.mp4', size: 131072, duration: 12, mimeType: 'video/mp4' })
    expect(page.data.errorMsg).toBe('')
  })

  it('reports an explicitly unsupported original video format before upload', () => {
    const app = appHarness()
    app.wx.chooseMessageFile = options => options.success({ tempFiles: [{ path: '/tmp/selected.tmp', name: '视频.avi', size: 1024 }] })
    const page = app.loadPage('pages/check/index.js'); page.selectModality(ev({ type: 'video' })); page.chooseVideoFile()
    expect(page.data.asset).toBe(null)
    expect(page.data.busy).toBe(false)
    expect(page.data.errorMsg).toMatch(/MP4 或 MOV/)
  })

  it.each([{ tempFiles: [] }, { tempFiles: [{ name: 'missing.mp4' }] }, undefined])('shows a recoverable error for an empty or unusable selector response', response => {
    const app = appHarness()
    app.wx.chooseMedia = options => options.success(response)
    const page = app.loadPage('pages/check/index.js'); page.selectModality(ev({ type: 'video' }))
    expect(() => page.chooseAsset()).not.toThrow()
    expect(page.data.errorMsg).toMatch(/未返回可读取的文件/)
    expect(page.data.asset).toBe(null)
    expect(page.data.busy).toBe(false)
  })

  it('releases busy state after a missing video-info callback without discarding the file', async () => {
    vi.useFakeTimers()
    try {
      const app = appHarness(); app.wx.getVideoInfo = vi.fn()
      const page = app.loadPage('pages/check/index.js'); page.selectModality(ev({ type: 'video' }))
      const pending = page.acceptAsset({ type: 'video', path: '/tmp/no-callback.mp4', name: '视频.mp4', size: 2048, mimeType: 'video/mp4' })
      expect(page.data.busy).toBe(true)
      await vi.advanceTimersByTimeAsync(2000); await pending
      expect(page.data.busy).toBe(false)
      expect(page.data.asset).toMatchObject({ path: '/tmp/no-callback.mp4', duration: null })
      expect(page.data.asset.durationLabel).toMatch(/待服务端验证/)
    } finally { vi.useRealTimers() }
  })

  it('leaves a prior selection intact when the user cancels', () => {
    const app = appHarness(); app.wx.chooseMessageFile = options => options.fail({ errMsg: 'chooseMessageFile:fail cancel' })
    const page = app.loadPage('pages/check/index.js'); page.selectModality(ev({ type: 'video' }))
    const previous = { type: 'video', name: '原视频.mp4', path: '/tmp/old.mp4', size: 1024 }
    page.setData({ asset: previous }); page.chooseVideoFile()
    expect(page.data.asset).toBe(previous)
    expect(page.data.errorMsg).toBe('')
  })

  it('reports a synchronous selector error instead of silently failing', () => {
    const app = appHarness(); app.wx.chooseMedia = () => { throw new Error('test selector unavailable') }
    const page = app.loadPage('pages/check/index.js'); page.selectModality(ev({ type: 'video' }))
    expect(() => page.chooseAsset()).not.toThrow()
    expect(page.data.errorMsg).toMatch(/test selector unavailable/)
    expect(page.data.errorMsg).toMatch(/聊天文件/)
  })

  it.each([{ size: 20 * 1024 * 1024 + 1, duration: 9, code: 'MEDIA_TOO_LARGE' }, { size: 1024, duration: 61, code: 'MEDIA_TOO_LONG' }])('keeps video size and duration limits before review', async asset => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js'); page.selectModality(ev({ type: 'video' }))
    await page.acceptAsset({ type: 'video', path: '/tmp/limit.mp4', name: '限额视频.mp4', mimeType: 'video/mp4', ...asset })
    expect(page.data.session.provider.code).toBe(asset.code)
    expect(page.data.status.canConfirm).toBe(false)
    expect(app.state.requestHeaders).toBe(null)
  })

  it('ignores a late video selection after changing the selected media type', () => {
    const app = appHarness(); let pending
    app.wx.chooseMedia = options => { pending = options }
    const page = app.loadPage('pages/check/index.js'); page.selectModality(ev({ type: 'video' })); page.chooseAsset()
    page.selectModality(ev({ type: 'image' }))
    pending.success({ tempFiles: [{ tempFilePath: '/tmp/late.mp4', size: 1024, duration: 9 }] })
    expect(page.data.modality).toBe('image')
    expect(page.data.asset).toBe(null)
  })

  it('does not let an old video metadata callback overwrite an opened case', async () => {
    const app = appHarness(); let metadata
    app.wx.getVideoInfo = options => { metadata = options }
    const page = app.loadPage('pages/check/index.js'); page.selectModality(ev({ type: 'video' }))
    const pending = page.acceptAsset({ type: 'video', path: '/tmp/pending.mp4', name: '待选视频.mp4', size: 2048 })
    const saved = app.flow.createSession({ text: '另一个视频案例', scene: 'other', asset: { type: 'video', path: '/tmp/saved.mp4', name: '案例视频.mp4', size: 4096, duration: 10 }, analysis: { ok: true, violations: [] } })
    app.store.save(saved); app.store.open(saved.id); page.onShow()
    metadata.success({ duration: 12 }); await pending
    expect(page.data.session.id).toBe(saved.id)
    expect(page.data.asset.path).toBe('/tmp/saved.mp4')
    expect(page._session.asset.path).toBe('/tmp/saved.mp4')
    expect(page.data.busy).toBe(false)
  })

  it('ignores an old selector response after opening a different video case', () => {
    const app = appHarness(); let selection
    app.wx.chooseMedia = options => { selection = options }
    const page = app.loadPage('pages/check/index.js'); page.selectModality(ev({ type: 'video' })); page.chooseAsset()
    const saved = app.flow.createSession({ text: '打开的案例', scene: 'other', asset: { type: 'video', path: '/tmp/saved.mp4', name: '案例视频.mp4', size: 4096, duration: 10 }, analysis: { ok: true, violations: [] } })
    app.store.save(saved); app.store.open(saved.id); page.onShow()
    selection.success({ tempFiles: [{ tempFilePath: '/tmp/late.mp4', size: 2048, duration: 12 }] })
    expect(page.data.session.id).toBe(saved.id)
    expect(page.data.asset.path).toBe('/tmp/saved.mp4')
  })
})

describe('automatic isolation when switching media reviews', () => {
  async function reviewedImage(app, page) {
    page.selectModality(ev({ type: 'image' }))
    await page.acceptAsset({ type: 'image', path: '/tmp/museum.jpg', name: '博物馆.jpg', size: 1024, mimeType: 'image/jpeg' })
    app.state.result = goodResult({ extractedText: '风筝博物馆门柱文字' })
    await page.runAI()
    expect(page.data.text).toBe('风筝博物馆门柱文字')
  }

  it('starts an audio review without the preceding image extraction and preserves its saved case', async () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    await reviewedImage(app, page); page.saveCase()
    const previous = app.store.list()[0]
    app.wx.showActionSheet = vi.fn(options => options.success({ tapIndex: 0 }))
    page.selectModality(ev({ type: 'audio' }))
    expect(app.wx.showActionSheet).not.toHaveBeenCalled()
    expect(page.data.text).toBe(''); expect(page.data.charCount).toBe(0)
    expect(page.data.session).toBe(null); expect(page.data.asset).toBe(null)
    page.probeAudio = async () => 10
    await page.acceptAsset({ type: 'audio', path: '/tmp/introduction.wav', name: '介绍.wav', size: 320078, mimeType: 'audio/wav' })
    const originalRequest = app.wx.request; let submitted
    app.wx.request = options => { if (options.method === 'POST') submitted = options.data; originalRequest(options) }
    app.state.result = goodResult({ extractedText: '这是一段自我介绍' })
    await page.runAI()
    expect(submitted.text).toBe('')
    expect(submitted.asset.type).toBe('audio')
    expect(JSON.stringify(submitted)).not.toContain('风筝博物馆')
    expect(page.data.text).toBe('这是一段自我介绍')
    expect(app.store.list().find(item => item.id === previous.id).draftText).toBe('风筝博物馆门柱文字')
  })

  it('allows fresh text entered after switching to accompany the first selected media', async () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    app.wx.showActionSheet = vi.fn()
    page.selectModality(ev({ type: 'image' }))
    page.onTextInput({ detail: { value: '手工茶杯的附带介绍' } })
    await page.acceptAsset({ type: 'image', path: '/tmp/cup.jpg', name: '茶杯.jpg', size: 1024 })
    expect(page.data.text).toBe('手工茶杯的附带介绍')
    expect(app.wx.showActionSheet).not.toHaveBeenCalled()
  })

  it.each(['text', 'audio', 'video'])('clears the preceding review and export feedback when switching to %s', async type => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    await reviewedImage(app, page)
    page.setData({ findings: [{ title: '旧线索' }], suggestions: [{ replacement: '旧建议' }], exportMsg: '旧报告已导出', exportFailed: true })
    app.wx.showActionSheet = vi.fn()
    page.selectModality(ev({ type }))
    expect(page.data.modality).toBe(type)
    expect(page.data.text).toBe(''); expect(page.data.charCount).toBe(0)
    expect(page.data.session).toBe(null); expect(page._session).toBe(null)
    expect(page.data.asset).toBe(null); expect(page.data.status).toBe(null)
    for (const field of ['findings', 'manualTasks', 'suggestions', 'platforms', 'events', 'segments', 'coverageItems']) expect(page.data[field]).toEqual([])
    expect(page.data.exportMsg).toBe(''); expect(page.data.exportFailed).toBe(false)
    expect(page.data.providerLabel).toBe('AI 未运行')
    expect(app.wx.showActionSheet).not.toHaveBeenCalled()
  })

  it('retains the current review when replacement file selection is cancelled', async () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    await reviewedImage(app, page)
    const currentId = page.data.session.id
    app.wx.chooseMedia = options => options.fail({ errMsg: 'chooseMedia:fail cancel' })
    page.chooseAsset()
    expect(page.data.modality).toBe('image')
    expect(page.data.asset.path).toBe('/tmp/museum.jpg')
    expect(page.data.text).toBe('风筝博物馆门柱文字')
    expect(page.data.session.id).toBe(currentId)
    expect(page.data.errorMsg).toBe('')
  })

  it('automatically clears text once a replacement image is selected', async () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    await reviewedImage(app, page)
    app.wx.showActionSheet = vi.fn(options => options.success({ tapIndex: 0 }))
    app.wx.chooseMedia = options => options.fail({ errMsg: 'chooseMedia:fail cancel' })
    page.chooseAsset()
    expect(app.wx.showActionSheet).not.toHaveBeenCalled()
    expect(page.data.text).toBe('风筝博物馆门柱文字')
    app.wx.chooseMedia = options => options.success({ tempFiles: [{ tempFilePath: '/tmp/new.jpg', size: 2048 }] })
    page.chooseAsset()
    expect(app.wx.showActionSheet).not.toHaveBeenCalled()
    expect(page.data.asset.path).toBe('/tmp/new.jpg')
    expect(page.data.text).toBe('')
    expect(page.data.session).toBe(null)
  })

  it('removes the text and results together with the selected media', async () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    await reviewedImage(app, page); page.removeAsset()
    expect(page.data.modality).toBe('image')
    expect(page.data.text).toBe(''); expect(page.data.asset).toBe(null)
    expect(page.data.session).toBe(null); expect(page.data.manualTasks).toEqual([])
  })

  it('starts with an empty draft when switching from text to image', () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    page.onTextInput({ detail: { value: '上一份文字稿' } }); page.runLocal()
    page.selectModality(ev({ type: 'image' }))
    expect(page.data.modality).toBe('image')
    expect(page.data.text).toBe(''); expect(page.data.charCount).toBe(0)
    expect(page.data.session).toBe(null)
  })

  it('does not reset a review when its already-active media button is tapped', async () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    await reviewedImage(app, page)
    const id = page.data.session.id
    page.selectModality(ev({ type: 'image' }))
    expect(page.data.text).toBe('风筝博物馆门柱文字')
    expect(page.data.session.id).toBe(id)
  })

  it('does not restore old export feedback after switching to a new review', async () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    await reviewedImage(app, page); let clipboard
    app.wx.setClipboardData = options => { clipboard = options }
    const pending = page.copyReport()
    await vi.waitFor(() => expect(clipboard).toBeTruthy())
    page.selectModality(ev({ type: 'audio' }))
    clipboard.success(); await pending
    expect(page.data.session).toBe(null)
    expect(page.data.text).toBe('')
    expect(page.data.exportMsg).toBe('')
    expect(page.data.exporting).toBe(false)
  })

  it('clears a prior export state when opening a saved case and ignores its late completion', async () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    await reviewedImage(app, page); let clipboard
    app.wx.setClipboardData = options => { clipboard = options }
    const pending = page.copyReport()
    await vi.waitFor(() => expect(clipboard).toBeTruthy())
    const saved = app.flow.createSession({ text: '另一个已保存案例', scene: 'other', analysis: { ok: true, violations: [] } })
    app.store.save(saved); app.store.open(saved.id); page.onShow()
    expect(page.data.exporting).toBe(false)
    clipboard.success(); await pending
    expect(page.data.text).toBe('另一个已保存案例')
    expect(page.data.session.id).toBe(saved.id)
    expect(page.data.exportMsg).toBe('')
    expect(page.data.exporting).toBe(false)
  })
})

function exportPage(app, type) {
  if (type === 'check') {
    const page = app.loadPage('pages/check/index.js')
    page.onTextInput({ detail: { value: '手作糕点欢迎品尝' } }); page.runLocal()
    return { page, start: () => page.exportReport(ev({ format: 'docx' })), copy: () => page.copyReport(), active: () => page.data.exporting }
  }
  const session = app.flow.createSession({ text: '手作糕点欢迎品尝', scene: 'feiyi', analysis: { ok: true, violations: [] } })
  app.store.save(session)
  const page = app.loadPage('pages/cases/index.js'); page.onShow()
  return { page, start: () => page.exportCase(ev({ id: session.id })), copy: () => page.copyCase(ev({ id: session.id })), active: () => page.data.exportingId, id: session.id }
}

describe('report export feedback in native pages', () => {
  it.each(['check', 'cases'])('%s falls back to plain-text summary when DevTools cannot preview Word', async type => {
    const app = appHarness()
    app.wx.getDeviceInfo = () => ({ platform: 'devtools' })
    app.wx.shareFileMessage = vi.fn()
    const { page, start, active } = exportPage(app, type)
    await start()
    expect(app.wx.shareFileMessage).not.toHaveBeenCalled()
    expect(app.state.clipboard).toContain('言合内容审核报告')
    expect(app.state.clipboard).toContain('当前稿')
    expect(app.state.clipboard).not.toMatch(/^#/m)
    expect(page.data.exportMsg).toMatch(/摘要/)
    expect(page.data.exportMsg).not.toMatch(/已导出 Word|Word 已导出|另存为 .*\.docx/)
    expect(page.data.exportFailed).toBe(false)
    expect(active()).toBeFalsy()
    expect(app.state.toasts.at(-1).title).toBe('内容已复制')
  })

  it('exports JSON from the latest unblurred text and invalidates the old confirmation', async () => {
    const app = appHarness(); const page = app.loadPage('pages/check/index.js')
    app.wx.getDeviceInfo = () => ({ platform: 'devtools' })
    app.state.result = goodResult()
    page.onTextInput({ detail: { value: '手作糕点欢迎品尝' } }); await page.runAI()
    for (const task of page.data.manualTasks.filter(item => item.pending)) page.decideTask(ev({ id: task.id }))
    page.confirmSession()
    expect(page.data.session.confirmed).toBe(true)
    const previousRevision = page.data.session.revision
    page.onTextInput({ detail: { value: '刚输入但未触发失焦的最新稿' } })
    expect(page._session.draftText).toBe('手作糕点欢迎品尝')
    await page.exportReport(ev({ format: 'json' }))
    const report = JSON.parse(app.state.clipboard)
    expect(report.draftText).toBe('刚输入但未触发失焦的最新稿')
    expect(report.confirmed).toBe(false)
    expect(report.needsRecheck).toBe(true)
    expect(report.revision).toBe(previousRevision + 1)
    expect(page.data.exportMsg).toMatch(/另存为 .*\.json/)
    expect(page.data.exporting).toBe(false)
    expect(page.data.exportFormat).toBe('')
  })

  it.each([
    ['check', 'start'], ['check', 'copy'], ['cases', 'start'], ['cases', 'copy']
  ])('%s prevents repeated export and copy while %s is pending, then clears loading', async (type, action) => {
    const app = appHarness()
    app.wx.getDeviceInfo = () => ({ platform: 'devtools' })
    let clipboard
    app.wx.setClipboardData = vi.fn(options => { clipboard = options })
    const subject = exportPage(app, type)
    const pending = subject[action]()
    expect(subject.active()).toBeTruthy()
    expect(subject.page.data.exportMsg).toMatch(/正在/)
    await subject.start(); await subject.copy()
    await Promise.resolve(); await Promise.resolve()
    expect(app.wx.setClipboardData).toHaveBeenCalledTimes(1)
    expect(subject.active()).toBeTruthy()
    clipboard.success()
    await pending
    expect(subject.active()).toBeFalsy()
    expect(subject.page.data.exportFailed).toBe(false)
    expect(subject.page.data.exportMsg).toContain('已复制')
    if (type === 'check') expect(subject.page.data.exportFormat).toBe('')
    else expect(subject.page.data.exportCaseId).toBe(subject.id)
  })

  it.each(['check', 'cases'])('%s catches clipboard failures and leaves visible recovery feedback', async type => {
    const app = appHarness()
    app.wx.getDeviceInfo = () => ({ platform: 'devtools' })
    app.wx.setClipboardData = options => options.fail({ errMsg: 'clipboard permission denied' })
    const { page, start, active } = exportPage(app, type)
    await expect(start()).resolves.toBeUndefined()
    expect(active()).toBeFalsy()
    expect(page.data.exportFailed).toBe(true)
    expect(page.data.exportMsg).toMatch(/未能复制.*剪贴板权限.*复制(报告|摘要)/)
    expect(app.state.toasts.at(-1).title).toBe('导出未完成，请查看提示')
  })

  it('reports cancelled case sharing honestly and allows a later explicit copy', async () => {
    const app = appHarness()
    app.wx.getDeviceInfo = () => ({ platform: 'ios' })
    app.wx.shareFileMessage = options => options.fail({ errMsg: 'shareFileMessage:fail cancel' })
    const { page, start, copy, active } = exportPage(app, 'cases')
    await start()
    expect(page.data.exportMsg).toMatch(/已取消.*尚未完成文件导出/)
    expect(page.data.exportFailed).toBe(false)
    expect(active()).toBeFalsy()
    expect(app.state.clipboard).toBe('')
    expect(app.state.toasts.at(-1).title).toBe('已取消导出')
    await copy()
    expect(app.state.clipboard).toContain('人工核验')
    expect(page.data.exportMsg).toMatch(/已复制.*(摘要|精简报告)/)
    expect(app.state.toasts.at(-1).title).toBe('内容已复制')
  })

  it('shows feedback when a case is no longer available', async () => {
    const app = appHarness(); const page = app.loadPage('pages/cases/index.js')
    await expect(page.exportCase(ev({ id: 'deleted-case' }))).resolves.toBeUndefined()
    expect(page.data.exportingId).toBe('')
    expect(page.data.exportCaseId).toBe('deleted-case')
    expect(page.data.exportFailed).toBe(true)
    expect(page.data.exportMsg).toMatch(/未找到.*案例/)
    expect(page.data.errorMsg).toMatch(/未找到.*案例/)
  })

  it('catches case lookup errors without leaving export loading active', async () => {
    const app = appHarness(); const { page, start } = exportPage(app, 'cases')
    app.wx.getStorageSync = () => { throw new Error('synthetic storage read failure') }
    await expect(start()).resolves.toBeUndefined()
    expect(page.data.exportingId).toBe('')
    expect(page.data.exportFailed).toBe(true)
    expect(page.data.exportMsg).toMatch(/无法读取本机存储.*存储状态/)
    expect(page.data.errorMsg).toMatch(/无法读取本机存储/)
    expect(app.state.toasts.at(-1).title).toBe('导出未完成，请查看提示')
  })

  it.each(['check', 'cases'])('%s exports an actual Word binary and reports an opened preview without claiming a saved file', async type => {
    const app = appHarness()
    app.wx.getDeviceInfo = () => ({ platform: 'devtools' })
    app.wx.openDocument = vi.fn(options => options.success())
    app.wx.shareFileMessage = vi.fn()
    const { page, start, active } = exportPage(app, type)
    await start()
    expect(app.state.writes).toHaveLength(1)
    const file = app.state.writes[0]
    expect(file.filePath).toMatch(/\.docx$/)
    expect(file.data).toBeInstanceOf(ArrayBuffer)
    expect([...new Uint8Array(file.data).slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04])
    expect(file.encoding).not.toBe('utf8')
    expect(app.wx.openDocument).toHaveBeenCalledWith(expect.objectContaining({ filePath: file.filePath, fileType: 'docx' }))
    expect(app.wx.shareFileMessage).not.toHaveBeenCalled()
    expect(app.state.clipboard).toBe('')
    expect(page.data.exportMsg).toMatch(/预览/)
    expect(page.data.exportMsg).not.toMatch(/已保存到/)
    expect(app.state.toasts.at(-1).title).toBe('Word 预览已打开')
    expect(active()).toBeFalsy()
  })

  it('copies a short plain-text summary with the current draft instead of complete history and platform drafts', async () => {
    const app = appHarness(); const { page } = exportPage(app, 'check')
    const history = 'HISTORY_DETAIL_ONLY_' + '完整旧事件'.repeat(120)
    const platform = 'PLATFORM_FULL_TEXT_ONLY_' + '三平台完整正文'.repeat(120)
    const latest = '这份刚修改的当前稿应保留在摘要中'
    page.renderSession({ ...page._session, platforms: { xhs: platform, douyin: platform, wechat: platform }, events: [...page._session.events, { type: 'old_detail', detail: { text: history } }] })
    page.onTextInput({ detail: { value: latest } })
    await page.copyReport()
    expect(app.state.clipboard).toContain(latest)
    expect(app.state.clipboard).toContain('人工核验')
    expect(app.state.clipboard).toMatch(/待核验 \d+ 项/)
    expect(app.state.clipboard).toContain('AI 尚未运行')
    expect(app.state.clipboard).not.toContain(history)
    expect(app.state.clipboard).not.toContain(platform)
    expect(app.state.clipboard).not.toMatch(/^#{1,6}\s/m)
    expect(app.state.clipboard.length).toBeLessThan(app.flow.toJSON(page._session).length / 2)
    expect(page.data.exportMsg).toMatch(/摘要|精简报告/)
  })

  it('offers Word as the primary file button and reserves JSON for the complete record', () => {
    const check = fs.readFileSync(path.join(root, 'pages/check/index.wxml'), 'utf8')
    const cases = fs.readFileSync(path.join(root, 'pages/cases/index.wxml'), 'utf8')
    expect(check).toMatch(/data-format="docx"[^>]*bindtap="exportReport"[^>]*>导出 Word<\/button>/)
    expect(check).toMatch(/data-format="json"[^>]*>完整 JSON<\/button>/)
    expect(check).toMatch(/bindtap="copyReport"[^>]*>复制摘要<\/button>/)
    expect(cases).toMatch(/bindtap="exportCase"[^>]*>导出 Word<\/button>/)
    expect(cases).toMatch(/bindtap="copyCase"[^>]*>复制摘要<\/button>/)
    expect(check).not.toContain('导出 Markdown')
  })
})


describe('问问言合 page decisions with synthetic replies', () => {
  const result = () => ({ kind:'chat', model:'synthetic-only', promptVersion:'chat-v1', answer:'请对照公开项目介绍核实。', proposedDraft:'【构造测试素材】欢迎了解风筝制作过程。' })
  const start = () => { const app=appHarness(); const page=app.loadPage('pages/check/index.js'); page.onTextInput({detail:{value:'【构造测试素材】手作风筝，欢迎了解。'}}); page.runLocal(); return {app,page} }
  it('keeps pending tasks and text until explicit application, then invalidates confirmation and adds a factual check', async () => {
    const {app,page}=start(); const original=page._session.draftText; const pending=page._session.manualTasks.length
    app.state.result=result(); page.onChatInput({detail:{value:'请改得自然一些'}}); await page.sendChat()
    expect(page._session.draftText).toBe(original); expect(page._session.manualTasks).toHaveLength(pending)
    expect(page.data.chatItems[0].canApply).toBe(true)
    page._session.confirmed=true; page.applyChatDraft(ev({id:page.data.chatItems[0].id}))
    expect(page._session.draftText).toBe(result().proposedDraft)
    expect(page._session.confirmed).toBe(false); expect(page.data.status.needsRecheck).toBe(true)
    expect(page._session.manualTasks.some(x=>x.reasonCode==='CHAT_DRAFT_FACT_REVIEW'&&x.status==='pending')).toBe(true)
    expect(page.data.chatItems[0].appliedAt).toBeTruthy()
    page.saveCase(); expect(app.store.list()[0].conversation[0].answer).toBe(result().answer)
  })
  it('rejects an old proposal after typing a new draft, even before textarea blur', async () => {
    const {app,page}=start(); app.state.result=result(); page.setData({chatQuestion:'请改写'}); await page.sendChat()
    page.onTextInput({detail:{value:'用户新写的稿件'}})
    expect(page.data.chatItems[0].canApply).toBe(false)
    page.applyChatDraft(ev({id:page.data.chatItems[0].id}))
    expect(page._session.draftText).toBe('用户新写的稿件'); expect(page.data.chatError).toContain('变化')
  })
  it('ignores a late reply after a different case replaces the current one', async () => {
    const {app,page}=start(); let options
    app.wx.request=value=>{ options=value }; page.setData({chatQuestion:'需要核验什么？'})
    const pending=page.sendChat(); expect(page.data.chatBusy).toBe(true)
    page.clearCurrentReview(); page.onTextInput({detail:{value:'第二个案例'}}); page.runLocal()
    const id=page._session.id; options.success({statusCode:200,data:{ok:true,result:result()}})
    await pending
    expect(page._session.id).toBe(id); expect(page._session.conversation).toBeUndefined(); expect(page.data.chatBusy).toBe(false)
  })
  it('clears conversation UI when changing scene, while retaining the input for the new review', async () => {
    const {app,page}=start(); app.state.result=result(); page.setData({chatQuestion:'请改写'}); await page.sendChat()
    const text=page.data.text; page.selectScene(ev({scene:'other'}))
    expect(page._session).toBeNull(); expect(page.data.chatItems).toEqual([]); expect(page.data.chatQuestion).toBe('')
    expect(page.data.showChat).toBe(false); expect(page.data.text).toBe(text)
  })
  it('retains an unsent question and records failure without changing obligations', async () => {
    const {app,page}=start(); app.state.fail=true; page.setData({chatQuestion:'未完成的问题'})
    const text=page._session.draftText; await page.sendChat()
    expect(page.data.chatQuestion).toBe('未完成的问题'); expect(page._session.draftText).toBe(text)
    expect(page.data.chatBusy).toBe(false); expect(page._session.events.at(-1).type).toBe('chat_failed')
    expect(page._session.conversation).toBeUndefined()
  })
})
