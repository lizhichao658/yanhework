import { describe, it, expect } from 'vitest'
import workflow from '../miniprogram/utils/review-workflow.js'

const { createSession, attachProvider, providerFailure, decideTask, decideSuggestion, editDraft, editPlatform, recheckSession, confirmSession, deriveStatus, toMarkdown, toJSON } = workflow
const clean = { ok: true, violations: [], dictionaryVersion: 'test-1' }
const hit = { ok: true, violations: [{ violationId: 'claim@0-4', matchedText: '全国第一', start: 0, end: 4, categoryName: '数据主张', reason: '缺少统计依据', suggestion: '补充依据或删除', riskLevel: 'medium', needManualCheck: true }] }
const ai = (extra = {}) => ({ model: 'test-lite', promptVersion: 'review-v1', coverage: 'completed_for_declared_scope', findings: [], manualChecks: [], suggestions: [], ...extra })
const create = (extra = {}) => createSession({ text: '手作糕点，欢迎品尝。', scene: 'laozihao', analysis: clean, ...extra })
function resolveAll(session) {
  return session.manualTasks.filter((item) => item.status === 'pending').reduce((current, item) => decideTask(current, item.id, { decision: 'no_issue_found', note: '已逐项对照原件和当前范围完成核验。', reviewer: '测试核验人' }), session)
}

describe('review state and manual fallback', () => {
  it('records AIGC metadata only when the provider generated content', () => {
    const generated = attachProvider(create(), ai({ rewrittenText: '改后文案', platforms: { xhs: '小红书稿' } }))
    expect(generated.provider.aiGenerated).toBe(true)
    expect(generated.provider.aiMetadata).toMatchObject({ method: 'model-rewrite', provider: 'volcengine-ark', model: 'test-lite', promptVersion: 'review-v1' })
    expect(Number.isNaN(Date.parse(generated.provider.aiMetadata.generatedAt))).toBe(false)
    expect(toMarkdown(generated)).toContain('AI 生成方式：model-rewrite')
    const findingsOnly = attachProvider(create(), ai({ findings: [{ id: 'F1', title: '提示', reason: '需核对', riskLevel: 'medium' }] }))
    expect(findingsOnly.provider.aiGenerated).toBe(false)
    expect(findingsOnly.provider.aiMetadata).toBeNull()
    expect(toMarkdown(findingsOnly)).toContain('AI 生成方式：本次无生成内容')
  })

  it('starts with an AI-not-run task even when local rules find nothing', () => {
    const session = create()
    expect(session.provider.status).toBe('not_run')
    expect(deriveStatus(session)).toMatchObject({ pendingCount: 1, canConfirm: false })
    expect(confirmSession(session).lastError.code).toBe('CONFIRMATION_BLOCKED')
    expect(session.events).toHaveLength(1)
  })

  it('a provider failure cannot silently pass, and a local recheck preserves the failure', () => {
    const failed = providerFailure(create(), 'NETWORK_ERROR', '网络不可达')
    const rechecked = recheckSession(failed, clean)
    expect(rechecked.provider).toMatchObject({ status: 'failed', code: 'NETWORK_ERROR' })
    expect(deriveStatus(rechecked).canConfirm).toBe(false)
    expect(rechecked.manualTasks.some((item) => item.reasonCode === 'AI_SERVICE_FAILED' && item.status === 'pending')).toBe(true)
    expect(confirmSession(rechecked).confirmed).toBe(false)
    const manual = confirmSession(resolveAll(rechecked))
    expect(manual.confirmed).toBe(true)
    expect(manual.provider.status).toBe('failed')
  })

  it('invalid provider results leave a failure task rather than remove the baseline', () => {
    const next = attachProvider(create(), { model: 'test-lite', coverage: 'completed_for_declared_scope', findings: 'none' })
    expect(next.provider.status).toBe('failed')
    expect(deriveStatus(next).canConfirm).toBe(false)
  })

  it('keeps coverage independent from findings and manual decisions', () => {
    const partial = attachProvider(create(), ai({ coverage: 'partial' }))
    expect(deriveStatus(partial)).toMatchObject({ findingCount: 0, pendingCount: 1, canConfirm: false })
    const confirmed = confirmSession(resolveAll(partial))
    expect(confirmed.confirmed).toBe(true)
    expect(confirmed.coverage).toBe('partial')
    expect(deriveStatus(confirmed).coverageLabel).toContain('部分覆盖')
  })

  it.each(['image', 'audio', 'video'])('requires manual media verification for %s even when a model claims full coverage', (type) => {
    const session = attachProvider(create({ asset: { type, name: 'sample' } }), ai())
    expect(session.coverage).toBe('partial')
    expect(deriveStatus(session).pendingCount).toBeGreaterThan(0)
    expect(deriveStatus(session).canConfirm).toBe(false)
    if (type === 'video') expect(session.manualTasks.some((item) => item.reasonCode === 'VIDEO_SAMPLING_GAP')).toBe(true)
  })

  it('change_required and evidence_required remain blocking even with notes', () => {
    const session = attachProvider(create({ analysis: hit }), ai())
    const item = session.manualTasks.find((part) => part.reasonCode === 'RULE_HIT')
    const change = decideTask(session, item.id, { decision: 'change_required', note: '稍后再改，先通过', reviewer: '甲' })
    expect(change.manualTasks.find((part) => part.id === item.id).status).toBe('pending')
    expect(confirmSession(change).lastError.code).toBe('CONFIRMATION_BLOCKED')
    const evidence = decideTask(session, item.id, { decision: 'evidence_required', note: '统计证明还没拿到', reviewer: '甲' })
    expect(deriveStatus(evidence).canConfirm).toBe(false)
  })

  it('requires reviewer and evidence before resolving a manual item', () => {
    const session = create()
    const next = decideTask(session, session.manualTasks[0].id, { decision: 'no_issue_found', note: '  ', reviewer: '甲' })
    expect(next.lastError.code).toBe('REVIEW_EVIDENCE_REQUIRED')
    expect(next.manualTasks[0].status).toBe('pending')
  })

  it('editing invalidates confirmation and model review; rules alone do not restore old AI coverage', () => {
    const confirmed = confirmSession(attachProvider(create(), ai()))
    expect(confirmed.confirmed).toBe(true)
    const edited = editDraft(confirmed, '另一个版本。')
    expect(edited).toMatchObject({ confirmed: false, needsRecheck: true, revision: 2 })
    expect(edited.provider.stale).toBe(true)
    expect(confirmed.draftText).toBe('手作糕点，欢迎品尝。')
    const rechecked = recheckSession(edited, clean)
    expect(rechecked.needsRecheck).toBe(false)
    expect(deriveStatus(rechecked).canConfirm).toBe(false)
    expect(attachProvider(rechecked, ai()).manualTasks.filter((item) => item.status === 'pending')).toHaveLength(0)
  })

  it('rejects provider responses from an explicitly older revision', () => {
    const session = editDraft(create(), '新稿')
    const result = attachProvider(session, ai({ revision: 1 }))
    expect(result.lastError.code).toBe('STALE_PROVIDER_RESULT')
    expect(result.provider.status).toBe('not_run')
  })

  it('repeated model calls reopen new findings rather than reuse old confirmations', () => {
    const result = ai({ findings: [{ id: 'claim', title: '核验数据', reason: '缺统计依据', riskLevel: 'medium' }] })
    const first = confirmSession(resolveAll(attachProvider(create(), result)))
    expect(first.confirmed).toBe(true)
    const second = attachProvider(first, result)
    expect(second.provider.run).toBe(2)
    expect(second.manualTasks.filter((item) => item.source === 'ai' && item.status === 'pending')).toHaveLength(1)
    expect(deriveStatus(second).canConfirm).toBe(false)
    expect(new Set(second.findings.map((item) => item.id)).size).toBe(second.findings.length)
  })

  it('only removes the video sound task when backend metadata verifies no audio track', () => {
    const source = create({ asset: { type: 'video', name: 'silent.mp4' } })
    const modelClaim = attachProvider(source, ai({ coverageDetails: { audio: 'not_applicable' } }))
    expect(modelClaim.manualTasks.some((item) => item.reasonCode === 'AUDIO_RECOGNITION_CHECK' && item.status === 'pending')).toBe(true)
    const verified = attachProvider(source, ai({ coverageDetails: { audio: 'not_applicable' }, assetMetadata: { hasAudio: false } }))
    expect(verified.manualTasks.some((item) => item.reasonCode === 'AUDIO_RECOGNITION_CHECK' && item.status === 'pending')).toBe(false)
    expect(verified.manualTasks.some((item) => item.reasonCode === 'VIDEO_SAMPLING_GAP' && item.status === 'pending')).toBe(true)
  })

  it('does not imply that editing a transcript has changed the original media', () => {
    const source = { type: 'video', name: 'original.mp4', path: 'local-original' }
    const edited = recheckSession(editDraft(attachProvider(create({ asset: source }), ai()), '删掉口播中的第一'), clean)
    expect(edited.asset).toEqual(source)
    expect(edited.mediaSourceUnchanged).toBe(true)
    expect(edited.manualTasks.some((item) => item.reasonCode === 'MEDIA_SOURCE_UNCHANGED' && item.status === 'pending')).toBe(true)
    expect(toMarkdown(edited)).toContain('文字稿修改不会改变原媒体')
  })

  it('first extraction creates a local recheck obligation without changing original media', () => {
    const session = attachProvider(create({ text: '', asset: { type: 'image' } }), ai({ extractedText: '全国第一' }))
    expect(session.originalText).toBe('全国第一')
    expect(session.draftText).toBe('全国第一')
    expect(session.needsRecheck).toBe(true)
    expect(deriveStatus(session).canConfirm).toBe(false)
  })
})

describe('suggestions and exports', () => {
  const suggestion = { id: 'one', original: '手作糕点', replacement: '手工制作糕点', reason: '明确制作方式' }

  it('applies a unique original sentence and creates an audit record and recheck obligation', () => {
    const session = attachProvider(create(), ai({ suggestions: [suggestion] }))
    const next = decideSuggestion(session, session.suggestions[0].id, { decision: 'accept', note: '采用建议' })
    expect(next.draftText).toBe('手工制作糕点，欢迎品尝。')
    expect(next.needsRecheck).toBe(true)
    expect(next.events.some((item) => item.type === 'suggestion_decision')).toBe(true)
    expect(session.draftText).toBe('手作糕点，欢迎品尝。')
  })

  it('refuses ambiguous repeated text instead of replacing the wrong occurrence', () => {
    const session = attachProvider(create({ text: '手作糕点，手作糕点。' }), ai({ suggestions: [suggestion] }))
    const next = decideSuggestion(session, session.suggestions[0].id, { decision: 'accept' })
    expect(next.lastError.code).toBe('REPLACEMENT_CONFLICT')
    expect(next.draftText).toBe(session.draftText)
    expect(next.suggestions[0].status).toBe('pending')
  })

  it('records rejected and manually edited suggestions', () => {
    const session = attachProvider(create(), ai({ suggestions: [suggestion] }))
    const rejected = decideSuggestion(session, session.suggestions[0].id, { decision: 'reject', note: '不符合实际工艺' })
    expect(rejected.suggestions[0].status).toBe('rejected')
    expect(rejected.draftText).toBe(session.draftText)
    const edited = decideSuggestion(session, session.suggestions[0].id, { decision: 'edit', replacement: '门店现制糕点', note: '依门店信息调整' })
    expect(edited.draftText).toContain('门店现制糕点')
    expect(edited.suggestions[0].decision).toBe('edit')
  })

  it('keeps full rewrites as proposals instead of overwriting original material', () => {
    const session = attachProvider(create(), ai({ rewrittenText: '这是一份 AI 改写稿。' }))
    expect(session.draftText).toBe('手作糕点，欢迎品尝。')
    expect(session.suggestions.some((item) => item.type === 'full_draft')).toBe(true)
  })

  it('requires a separate verification of generated and edited platform drafts', () => {
    const session = attachProvider(create(), ai({ platforms: { xhs: '小红书稿', douyin: '抖音稿', wechat: '微信稿' } }))
    expect(deriveStatus(session).canConfirm).toBe(false)
    const confirmed = confirmSession(resolveAll(recheckSession(session, clean, { xhs: clean, douyin: clean, wechat: clean })))
    const edited = editPlatform(confirmed, 'xhs', '新的小红书稿')
    expect(edited.confirmed).toBe(false)
    expect(edited.needsRecheck).toBe(true)
    expect(edited.platforms.xhs).toBe('新的小红书稿')
    expect(confirmed.platforms.xhs).toBe('小红书稿')
    const regenerated = attachProvider(confirmed, ai({ platforms: { xhs: '重新生成但尚未核验' } }))
    expect(regenerated.manualTasks.some((item) => item.source === 'platform' && item.status === 'pending')).toBe(true)
    expect(deriveStatus(regenerated).canConfirm).toBe(false)
  })

  it('exports the current status, scope, drafts, provider and decision audit trail', () => {
    const initial = attachProvider(create({ analysis: hit }), ai({ platforms: { xhs: '平台稿' } }))
    const done = confirmSession(resolveAll(recheckSession(initial, hit, { xhs: clean })))
    const markdown = toMarkdown(done)
    expect(markdown).toContain('已完成人工确认')
    expect(markdown).toContain('原文／首次识别文本')
    expect(markdown).toContain('当前文字稿')
    expect(markdown).toContain('test-lite')
    expect(markdown).toContain('测试核验人')
    expect(markdown).toContain('manual_decision')
    expect(markdown).toContain('平台稿')
    const exported = JSON.parse(toJSON(done))
    expect(exported.events.at(-1).type).toBe('session_confirmed')
    expect(exported.confirmedRevision).toBe(exported.revision)
  })
})

describe('independent rule review for all platform drafts', () => {
  it('does not approve a high risk platform draft just because the main text is clean', () => {
    const highRisk = { ok: true, violations: [{ violationId: 'absolute@0-4', matchedText: '全国第一', start: 0, end: 4, categoryName: '绝对化表述', riskLevel: 'high', reason: '缺少依据', suggestion: '修改当前平台稿' }] }
    const session = attachProvider(create(), ai({ platforms: { xhs: '全国第一', douyin: '普通口播', wechat: '' } }))
    expect(session.needsRecheck).toBe(true)
    const checked = recheckSession(session, clean, { xhs: highRisk, douyin: clean })
    expect(checked.needsRecheck).toBe(false)
    const finding = checked.findings.find((item) => item.source === 'platform_rule' && !item.stale)
    expect(finding).toMatchObject({ platformKey: 'xhs', quote: '全国第一', riskLevel: 'high', title: '[小红书] 绝对化表述' })
    expect(finding.location).toMatchObject({ type: 'platformTextRange', platformKey: 'xhs', start: 0, end: 4 })
    const current = checked.manualTasks.find((item) => item.source === 'platform_rule' && item.status === 'pending')
    const changed = decideTask(checked, current.id, { decision: 'change_required', reviewer: '甲', note: '需要删除没有依据的排名' })
    expect(confirmSession(changed).lastError.code).toBe('CONFIRMATION_BLOCKED')
    expect(checked.manualTasks.some((item) => item.reasonCode === 'PLATFORM_DRAFT_CHECK' && item.status === 'pending')).toBe(true)
  })

  it('keeps missing or invalid platform analysis blocking after checking the main draft', () => {
    const session = attachProvider(create(), ai({ platforms: { xhs: '小红书稿', douyin: '抖音稿', wechat: '微信稿' } }))
    const mainOnly = recheckSession(session, clean)
    expect(mainOnly.needsRecheck).toBe(true)
    expect(mainOnly.manualTasks.filter((item) => item.reasonCode === 'PLATFORM_RECHECK_REQUIRED' && item.status === 'pending')).toHaveLength(3)
    const attemptedManualBypass = resolveAll(mainOnly)
    expect(deriveStatus(attemptedManualBypass).canConfirm).toBe(false)
    const partlyChecked = recheckSession(mainOnly, clean, { xhs: clean, douyin: { ok: false, violations: [] } })
    expect(partlyChecked.manualTasks.filter((item) => item.reasonCode === 'PLATFORM_RECHECK_REQUIRED' && item.status === 'pending').map((item) => item.platformKey).sort()).toEqual(['douyin', 'wechat'])
    expect(deriveStatus(partlyChecked).canConfirm).toBe(false)
    const checked = recheckSession(partlyChecked, clean, { douyin: clean, wechat: clean })
    expect(checked.needsRecheck).toBe(false)
    expect(checked.manualTasks.some((item) => item.reasonCode === 'PLATFORM_DRAFT_CHECK' && item.status === 'pending')).toBe(true)
    expect(confirmSession(resolveAll(checked)).confirmed).toBe(true)
  })

  it('invalidates platform results when either the body or a platform changes, keeping prior findings in the report', () => {
    const session = recheckSession(attachProvider(create(), ai({ platforms: { xhs: '全国第一', douyin: '', wechat: '' } })), clean, { xhs: hit })
    const confirmed = confirmSession(resolveAll(session))
    expect(confirmed.confirmed).toBe(true)
    const mainEdited = editDraft(confirmed, '改后的正文')
    expect(mainEdited.findings.filter((item) => item.source === 'platform_rule').every((item) => item.stale)).toBe(true)
    expect(deriveStatus(recheckSession(mainEdited, clean)).needsRecheck).toBe(true)
    const platformEdited = editPlatform(confirmed, 'xhs', '已修改的平台稿')
    expect(platformEdited.findings.filter((item) => item.source === 'platform_rule').every((item) => item.stale)).toBe(true)
    expect(deriveStatus(recheckSession(platformEdited, clean)).needsRecheck).toBe(true)
    expect(toMarkdown(platformEdited)).toContain('[小红书] 数据主张')
    expect(toMarkdown(platformEdited)).toContain('平台稿规则复检记录')
  })
})
