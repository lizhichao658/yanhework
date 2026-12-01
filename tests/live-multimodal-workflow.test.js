import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import fixture from './fixtures/live-multimodal-2026-10-25.json'
import flow from '../miniprogram/utils/review-workflow.js'
import rules from '../miniprogram/utils/engine-instance.js'
import reports from '../miniprogram/utils/report-content.js'
import word from '../miniprogram/utils/word-document.js'

// Replays of four recorded responses verify downstream workflow and export
// invariants. They do not measure recognition accuracy or model reliability.
const platforms = ['xhs', 'douyin', 'wechat']
const network = vi.fn(() => { throw new Error('This regression suite must never call a live model') })
beforeAll(() => { vi.stubGlobal('fetch', network) })
afterAll(() => { expect(network).not.toHaveBeenCalled(); vi.unstubAllGlobals() })

function replay(record, includePlatformAnalyses = true) {
  const scene = record.specimen.scene
  const asset = { ...record.metadata, sha256: record.sha256 }
  const initial = flow.createSession({ text: '', scene, asset, analysis: rules.engine.analyze('', { scene }) })
  const attached = flow.attachProvider(initial, record.result)
  const platformAnalyses = {}
  if (includePlatformAnalyses) {
    for (const key of platforms) {
      if (attached.platforms[key].trim()) platformAnalyses[key] = rules.engine.analyze(attached.platforms[key], { scene })
    }
  }
  const session = flow.recheckSession(attached, rules.engine.analyze(attached.draftText, { scene }), platformAnalyses)
  return { initial, attached, session, asset }
}
function pending(session) { return session.manualTasks.filter(item => item.status === 'pending') }
function findRecord(id) { return fixture.cases.find(item => item.specimen.sampleId === id) }
function copy(value) { return JSON.parse(JSON.stringify(value)) }

// Word's separate writer tests validate archive structure and CRCs. Here we
// inspect document.xml to verify the live-result summary actually reaches Word.
function wordText(report) {
  const bytes = Buffer.from(word.createWordDocument(report))
  let offset = 0
  while (offset + 30 < bytes.length && bytes.readUInt32LE(offset) === 0x04034b50) {
    const size = bytes.readUInt32LE(offset + 18)
    const nameLength = bytes.readUInt16LE(offset + 26)
    const extraLength = bytes.readUInt16LE(offset + 28)
    const name = bytes.subarray(offset + 30, offset + 30 + nameLength).toString('utf8')
    const start = offset + 30 + nameLength + extraLength
    if (name === 'word/document.xml') {
      expect(bytes.readUInt16LE(offset + 8)).toBe(0)
      const xml = bytes.subarray(start, start + size).toString('utf8')
      const decoded = Array.from(xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g), match => match[1]).join('\n')
      return decoded.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
    }
    offset = start + size
  }
  throw new Error('Word document.xml was not generated')
}

describe('recorded audit-v2 multimodal workflow replay (not an accuracy benchmark)', () => {
  it('keeps provenance and licenses without copying credentials, media encodings or precomputed checks', () => {
    expect(fixture.recordedOn).toBe('2026-10-25')
    expect(fixture.cases.map(item => item.specimen.sampleId)).toEqual(['I-001', 'A-001', 'V-001', 'V-002'])
    function inspect(value) {
      if (typeof value === 'string') expect(value).not.toMatch(/(?:^|[\s"'=])[a-z]:[\\/]|data:[^\s,]+;base64,|wxfile:\/\//i)
      if (!value || typeof value !== 'object') return
      for (const [key, entry] of Object.entries(value)) {
        expect(key).not.toMatch(/^(?:data|base64|apiKey|api_key|authorization|headers|httpHeaders|session|checks)$/i)
        inspect(entry)
      }
    }
    inspect(fixture)
    for (const record of fixture.cases) {
      expect(record.sha256).toMatch(/^[0-9a-f]{64}$/)
      expect(record.specimen.source).toBeTruthy()
      expect(record.specimen.author).toBeTruthy()
      expect(record.specimen.license).toBeTruthy()
      expect(record.result.promptVersion).toBe('audit-v2')
    }
  })

  it.each(fixture.cases)('$specimen.sampleId preserves partial coverage, current pending tasks and the Word summary', record => {
    const recordedResult = JSON.stringify(record.result)
    const { initial, attached, session, asset } = replay(record)
    expect(attached.provider.status).toBe('completed')
    expect(attached.draftText).toBe(record.result.extractedText)
    expect(attached.needsRecheck).toBe(true)
    expect(session.needsRecheck).toBe(false)
    expect(session.coverage).toBe('partial')
    expect(session.asset).toEqual(asset)
    expect(initial.asset).toEqual(asset)
    expect(session.mediaSourceUnchanged).toBe(true)
    expect(session.confirmed).toBe(false)
    expect(flow.deriveStatus(session).canConfirm).toBe(false)
    expect(flow.confirmSession(session).lastError.code).toBe('CONFIRMATION_BLOCKED')
    const tasks = pending(session)
    for (const check of record.result.manualChecks) {
      expect(tasks.some(task => task.source === 'ai' && task.reasonCode === check.reasonCode && task.title === check.title)).toBe(true)
    }
    expect(tasks.some(task => task.reasonCode === 'MODEL_EXTRACTION_REVIEW')).toBe(true)
    expect(tasks.some(task => task.reasonCode === 'AI_GENERATED_FACT_REVIEW')).toBe(true)
    expect(tasks.some(task => task.reasonCode === 'PLATFORM_DRAFT_CHECK')).toBe(true)
    expect(tasks.some(task => task.reasonCode === 'PLATFORM_RECHECK_REQUIRED')).toBe(false)
    for (const key of platforms) {
      const check = session.platformRuleChecks[key]
      expect(check.revision).toBe(session.revision)
      expect(check.analysis).toEqual(rules.engine.analyze(session.platforms[key], { scene: session.scene }))
    }

    // Inject synthetic export-only sentinels into a copy, never into the
    // recorded provider result, to prove byte/event omission is not vacuous.
    const exportInput = copy(session)
    exportInput.asset.data = 'TEST_ONLY_RAW_MEDIA_BYTES_DO_NOT_EXPORT'
    exportInput.asset.base64 = 'TEST_ONLY_MEDIA_ENCODING_DO_NOT_EXPORT'
    exportInput.events.push({ type: 'TEST_ONLY_RAW_EVENT_DO_NOT_EXPORT', detail: { note: 'TEST_ONLY_EVENT_DETAIL_DO_NOT_EXPORT' } })
    const before = JSON.stringify(exportInput)
    const summary = reports.buildSummary(exportInput)
    const documentText = wordText(summary)
    expect(summary.text).toContain('部分覆盖')
    expect(summary.text).toContain('待核验 ' + tasks.length + ' 项')
    expect(summary.text).toContain('媒体原件未由本工具修改')
    expect(documentText).toContain(record.result.extractedText)
    for (const task of tasks) {
      expect(summary.text).toContain(task.title)
      expect(documentText).toContain(task.title)
      if (task.reason) expect(documentText).toContain(task.reason)
      if (task.action) expect(documentText).toContain(task.action)
    }
    expect(documentText).not.toMatch(/TEST_ONLY_|data:(?:image|audio|video)\/|"events"|"reasonCode"|"textHash"/)
    expect(JSON.stringify(exportInput)).toBe(before)
    expect(JSON.stringify(record.result)).toBe(recordedResult)
  })

  it('does not mistake the silent V-001 audio track for a video without a track', () => {
    const record = findRecord('V-001')
    const { session } = replay(record)
    expect(record.metadata.hasAudio).toBe(true)
    expect(record.result.usage.audioTokens).toBe(110)
    expect(session.asset.hasAudio).toBe(true)
    expect(session.coverageDetails.audio).toBe('model_reviewed')
    expect(pending(session).some(task => task.reasonCode === 'AUDIO_RECOGNITION_CHECK')).toBe(true)
    expect(pending(session).some(task => task.reasonCode === 'VIDEO_SAMPLING_GAP')).toBe(true)
    expect(pending(session).some(task => task.reasonCode === 'LOW_READABILITY' && task.title === '音频内容待人工复核')).toBe(true)
    const summary = reports.buildSummary(session)
    expect(summary.text).toContain('无法确认是否存在口播、背景解说或配乐信息')
    expect(wordText(summary)).toContain('音频内容待人工复核')
  })

  it('retains both sides of the recorded V-002 price-condition conflict and fictional labels', () => {
    const record = findRecord('V-002')
    const { session } = replay(record)
    expect(record.result.extractedText).toContain('仅限满99元订单加购')
    expect(record.result.extractedText).toContain('没有任何消费门槛')
    const finding = session.findings.find(item => item.source === 'ai' && !item.stale && item.title === '促销信息音画矛盾')
    expect(finding).toMatchObject({ riskLevel: 'high', location: { type: 'wholeAsset' } })
    expect(finding.quote).toContain('仅限满99元订单加购')
    expect(finding.quote).toContain('没有任何消费门槛')
    expect(pending(session).some(task => task.findingId === finding.id)).toBe(true)
    for (const key of platforms) {
      expect(session.platforms[key]).toContain('【虚构测试】')
      expect(session.platforms[key]).toContain('仅限满99元订单加购')
    }
    const documentText = wordText(reports.buildSummary(session))
    expect(documentText).toContain('促销信息音画矛盾')
    expect(documentText).toContain('仅限满99元订单加购')
    expect(documentText).toContain('没有任何消费门槛')
    expect(documentText).toContain('需人工定位')
  })

  it('keeps the observed A-001 generated-fact drift pending even after all platform rule checks', () => {
    const record = findRecord('A-001')
    expect(record.result.extractedText).not.toContain('分享生活片段')
    expect(record.result.platforms.douyin).toContain('有空会分享生活片段')
    const { session } = replay(record)
    const factTask = pending(session).find(task => task.reasonCode === 'AI_GENERATED_FACT_REVIEW')
    expect(factTask).toBeDefined()
    expect(factTask.action).toContain('没有原件依据时不能确认')
    expect(flow.deriveStatus(session).canConfirm).toBe(false)
    const documentText = wordText(reports.buildSummary(session))
    expect(documentText).toContain(factTask.title)
    expect(documentText).toContain(factTask.action)
    expect(documentText).toContain('抖音稿：已完成当前版本规则复检')
    expect(documentText).toContain('事实与表述须结合人工核验记录确认')
  })

  it('requires independent checks for the actual generated platform drafts, not just their extracted media text', () => {
    const { session } = replay(findRecord('V-002'), false)
    expect(session.needsRecheck).toBe(true)
    expect(flow.deriveStatus(session).canConfirm).toBe(false)
    const missing = pending(session).filter(task => task.reasonCode === 'PLATFORM_RECHECK_REQUIRED')
    expect(missing.map(task => task.platformKey).sort()).toEqual([...platforms].sort())
    const documentText = wordText(reports.buildSummary(session))
    for (const task of missing) expect(documentText).toContain(task.title)
    expect(documentText).toContain('当前文字或平台稿尚未完成规则复检')
  })
})
