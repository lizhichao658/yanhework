import { describe, expect, it } from 'vitest'
import ark from '../server/ark.cjs'
import workflow from '../miniprogram/utils/review-workflow.js'

const config = {
  models: { text: 'test-text', image: 'test-image', audio: 'test-audio', video: 'test-video' },
  promptVersion: 'audit-v2', fps: 1
}
const raw = () => ({
  extractedText: '', summary: '已分析所提供内容，仍需对照事实与原件。', findings: [],
  manualChecks: [], suggestions: [], rewrittenText: '', platforms: { xhs: '', douyin: '', wechat: '' }
})
const input = (asset) => ({ text: '构造测试', scene: 'feiyi', analysis: { ok: true, violations: [] }, ...(asset ? { asset } : {}) })
const normalize = (asset) => ark.normalizeResult(raw(), input(asset), config)

describe('coverage wording follows the submitted modality without widening coverage', () => {
  it('keeps text scope free of media sampling or transcription claims', () => {
    const result = normalize()
    expect(result.coverage).toBe('completed_for_declared_scope')
    expect(result.coverageDetails).toMatchObject({ visual: 'not_applicable', audio: 'not_applicable', fullDuration: false, sampled: false, fps: null })
    expect(result.coverageDetails.note).toContain('文本内容初筛')
    expect(result.coverageDetails.note).not.toMatch(/视频|音轨|转写|采样/)
  })

  it.each([
    ['image', ['小字', '遮挡', '原图'], { visual: 'model_reviewed', audio: 'not_applicable' }],
    ['audio', ['未听清', '背景声音', '原音频', '不宣称全程准确转写'], { visual: 'not_applicable', audio: 'model_reviewed' }]
  ])('describes %s limitations and retains extraction verification', (type, expectedWords, expectedCoverage) => {
    const result = normalize({ type, hasAudio: type === 'audio' })
    expect(result.coverage).toBe('partial')
    expect(result.coverageDetails).toMatchObject({ ...expectedCoverage, fullDuration: false, sampled: false, fps: null })
    expectedWords.forEach(word => expect(result.coverageDetails.note).toContain(word))
    expect(result.coverageDetails.note).not.toMatch(/视频|全片|采样策略/)
    expect(result.manualChecks.some(item => item.reasonCode === 'MODEL_EXTRACTION_REVIEW')).toBe(true)
    const session = workflow.attachProvider(workflow.createSession({ text: '构造测试', scene: 'feiyi', analysis: { ok: true, violations: [] } }), result)
    expect(workflow.deriveStatus(session).canConfirm).toBe(false)
  })

  it('describes sampled video and requires audio and visual comparison', () => {
    const result = normalize({ type: 'video', hasAudio: true, audioDecodable: true })
    expect(result.coverage).toBe('partial')
    expect(result.coverageDetails).toMatchObject({ visual: 'sampled', audio: 'model_reviewed', fullDuration: false, sampled: true, fps: 1 })
    expect(result.coverageDetails.note).toContain('不宣称全片覆盖')
    expect(result.coverageDetails.note).toContain('音画一致性')
    expect(result.coverageDetails.note).toContain('人工回放核验')
  })

  it('does not describe an undetected video audio track as reviewed', () => {
    const result = normalize({ type: 'video', hasAudio: false })
    expect(result.coverageDetails.audio).toBe('not_applicable')
    expect(result.coverageDetails.note).toContain('未检测到音轨')
    expect(result.coverageDetails.note).not.toContain('音轨、转写与音画一致性')
  })

  it('keeps undecodable video audio explicitly unverified and pending', () => {
    const result = normalize({ type: 'video', hasAudio: true, audioDecodable: false })
    expect(result.coverageDetails.audio).toBe('not_verified')
    expect(result.coverageDetails.note).toContain('未验证可解码声音')
    expect(result.manualChecks.some(item => item.reasonCode === 'AUDIO_DECODE_FAILED')).toBe(true)
    expect(result.manualChecks.some(item => item.reasonCode === 'MODEL_EXTRACTION_REVIEW')).toBe(true)
  })
})
