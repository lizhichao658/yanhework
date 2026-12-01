import { describe, it, expect } from 'vitest'
import { buildLawContext } from '../server/law-context.cjs'
import { applyCitationPolicy, citationsIn } from '../server/law-citations.cjs'
import ark from '../server/ark.cjs'

const config = {
  models: { text: 'test-text', image: 'test-image', audio: 'test-audio', video: 'test-video' },
  promptVersion: 'audit-v2',
  fps: 1
}

const violations = [
  { violationId: 'ADV-001', lawRef: '《中华人民共和国广告法》第九条第（三）项' },
  { violationId: 'DAT-001', lawRef: '《中华人民共和国反不正当竞争法》第九条（2025年修订）' }
]

function resultWith(finding) {
  return {
    findings: [Object.assign({ id: 'AI-F1', title: '风险线索', reason: '', suggestion: '' }, finding)],
    manualChecks: []
  }
}

describe('law citations', function () {
  it('accepts citations that exist and were retrieved', function () {
    const context = buildLawContext(violations)
    const result = resultWith({ reason: '该表述违反《广告法》第九条。' })
    expect(applyCitationPolicy(result, context, violations).issues).toEqual([])
    expect(result.manualChecks).toEqual([])
  })

  it('flags a citation that is not in the registry', function () {
    const context = buildLawContext(violations)
    const result = resultWith({ reason: '该表述违反《广告法》第九百条。' })
    const report = applyCitationPolicy(result, context, violations)
    expect(report.issues[0].type).toBe('unregistered')
    expect(result.manualChecks[0].reasonCode).toBe('LAW_CITATION_REVIEW')
    expect(result.manualChecks[0].title).toContain('广告法第九百条')
  })

  it('flags a registered article that was not retrieved', function () {
    const context = buildLawContext(violations)
    const result = resultWith({ reason: '该表述违反《广告法》第十七条。' })
    const report = applyCitationPolicy(result, context, violations)
    expect(report.issues[0].type).toBe('not_retrieved')
    expect(result.manualChecks.some((item) => item.reasonCode === 'LAW_CITATION_REVIEW')).toBe(true)
  })

  it('flags a superseded article with the replacement hint', function () {
    const context = buildLawContext(violations)
    const result = resultWith({ reason: '该表述违反《反不正当竞争法》第八条。' })
    const report = applyCitationPolicy(result, context, violations)
    expect(report.issues[0].type).toBe('superseded')
    expect(result.manualChecks[0].reason).toContain('第九条')
  })

  it('deduplicates the same citation across fields', function () {
    const context = buildLawContext(violations)
    const result = resultWith({ title: '《广告法》第十七条', reason: '《广告法》第十七条', suggestion: '' })
    const report = applyCitationPolicy(result, context, violations)
    expect(report.issues).toHaveLength(1)
    expect(result.manualChecks).toHaveLength(1)
  })

  it('adds a fallback task when rules cited a law but no text was retrieved', function () {
    const result = resultWith({ reason: '可能存在合规风险。' })
    const report = applyCitationPolicy(result, null, violations)
    expect(report.issues[0].type).toBe('no_context')
    expect(result.manualChecks[0].reasonCode).toBe('LAW_CONTEXT_UNAVAILABLE')
  })

  it('leaves results without citations untouched', function () {
    const context = buildLawContext(violations)
    const result = resultWith({ reason: '存在绝对化用语风险。' })
    expect(applyCitationPolicy(result, context, violations).added).toBe(0)
    expect(result.citationIssues).toBeUndefined()
  })

  it('extracts citations with and without book-title marks', function () {
    expect(citationsIn('依据《中华人民共和国广告法》第九条')).toEqual([{ law: '中华人民共和国广告法', article: '第九条', raw: '《中华人民共和国广告法》第九条' }])
    expect(citationsIn('依据广告法第九条')).toEqual([{ law: '广告法', article: '第九条', raw: '广告法第九条' }])
  })

  it('runs the policy inside normalizeResult', function () {
    const context = buildLawContext(violations)
    const raw = {
      extractedText: '', summary: '已分析所提供内容。',
      findings: [{ title: '绝对化用语', reason: '该表述违反《广告法》第十七条。', riskLevel: 'high', quote: '测试', locationHint: '全文', suggestion: '删除' }],
      manualChecks: [], suggestions: [], rewrittenText: '', platforms: { xhs: '', douyin: '', wechat: '' }
    }
    const result = ark.normalizeResult(raw, { text: '测试文案', scene: 'laozihao', analysis: { violations }, lawContext: context }, config)
    expect(result.citationIssues[0].type).toBe('not_retrieved')
    expect(result.manualChecks.some((item) => item.reasonCode === 'LAW_CITATION_REVIEW')).toBe(true)
  })
})
