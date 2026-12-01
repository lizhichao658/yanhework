/* Review state is independent from wx, storage and the provider transport. */
const MODALITIES = ['text', 'image', 'audio', 'video']
const DECISIONS = ['no_issue_found', 'change_required', 'evidence_required', 'not_applicable']
const LEVELS = ['high', 'medium', 'low']
const PLATFORM_LABELS = { xhs: '小红书', douyin: '抖音', wechat: '微信' }
const COVERAGE_LABELS = {
  not_started: 'AI 尚未完成审查',
  partial: '部分覆盖，需人工核验',
  completed_for_declared_scope: '已检查声明范围，事实仍需核验'
}

function clone(value) { return value === undefined ? undefined : JSON.parse(JSON.stringify(value)) }
function now() { return new Date().toISOString() }
function str(value) { return typeof value === 'string' ? value : '' }
function hash(value) {
  let out = 2166136261
  for (let i = 0; i < value.length; i++) out = Math.imul(out ^ value.charCodeAt(i), 16777619)
  return (out >>> 0).toString(36)
}
function event(session, type, detail) {
  session.updatedAt = now()
  session.events.push({ id: 'event-' + (session.events.length + 1), at: session.updatedAt, type, revision: session.revision, detail: clone(detail || {}) })
  return session
}
function start(session) { const next = clone(session); delete next.lastError; return next }
function error(session, code, message, detail) {
  session.lastError = { code, message }
  return event(session, 'operation_blocked', { code, message, detail: detail || null })
}
function task(session, code, title, reason, action, extra) {
  return Object.assign({
    id: 'task-' + code.toLowerCase() + '-v' + session.revision,
    title, reason, action, reasonCode: code, location: '',
    status: 'pending', decision: '', note: '', reviewer: '', revision: session.revision,
    source: 'coverage',
  }, extra || {})
}
function addTask(session, item) {
  const existing = session.manualTasks.find((part) => part.id === item.id)
  if (!existing) session.manualTasks.push(item)
  else if (existing.status === 'superseded') Object.assign(existing, item)
}
function aiBaseline(session, code, reason) {
  addTask(session, task(session, code || 'AI_NOT_RUN', 'AI 审查尚未完成', reason || '当前仅有本地规则初筛，语义、事实与素材内容尚未由 AI 分析。', '连接 AI 重新审查；无法调用时逐项人工核对当前版本并记录依据。'))
}
function mediaTasks(session) {
  if (session.modality === 'image') {
    addTask(session, task(session, 'IMAGE_RECOGNITION_CHECK', '核对原图与识别文字', '模型识图存在漏字、细字和遮挡误识别的可能；未建立独立 OCR 基准。', '对照原图核对文字、标识、授权和画面含义；无法确认时保留待办。'))
  }
  if (session.modality === 'audio' || (session.modality === 'video' && session.asset.hasAudio !== false)) {
    addTask(session, task(session, 'AUDIO_RECOGNITION_CHECK', '核对音轨、转写与非语音信息', '音轨识别和转写可能遗漏方言、背景人声、音效与语境，模型完成调用不等于逐秒核对原件。', '播放原音轨，核对转写、说话者、音效和引用授权；记录核验时间段。'))
  }
  if (session.modality === 'video') {
    addTask(session, task(session, 'VIDEO_SAMPLING_GAP', '核对采样外画面与音画一致性', '视频视觉理解依赖采样，短暂字幕、转场画面及音画矛盾可能被遗漏。', '完整播放视频，对照字幕与口播逐段核验，尤其是采样外画面。'))
  }
}
function addRuleAnalysis(session, analysis) {
  session.analysis = clone(analysis || { ok: false, violations: [] })
  session.localAnalysisValid = !!analysis && analysis.ok !== false && Array.isArray(analysis.violations)
  if (!session.localAnalysisValid) {
    addTask(session, task(session, 'LOCAL_ANALYSIS_UNAVAILABLE', '本地规则检查未完成', '规则结果缺失或无效，不能据此判断未发现风险。', '恢复本地规则检查，或人工逐项审查当前文本。', { source: 'rule' }))
    return
  }
  analysis.violations.forEach((violation, index) => {
    const key = str(violation.violationId) || str(violation.id) || ('hit-' + index)
    const id = 'rule-' + key + '-v' + session.revision
    const finding = {
      id, violationId: key, source: 'rule', revision: session.revision, stale: false,
      title: str(violation.categoryName) || '规则命中，需核验',
      reason: str(violation.reason), riskLevel: LEVELS.indexOf(violation.riskLevel) >= 0 ? violation.riskLevel : 'medium',
      quote: str(violation.matchedText), location: { start: violation.start, end: violation.end },
      suggestion: str(violation.suggestion), lawRef: str(violation.lawRef)
    }
    finding.level = finding.riskLevel
    session.findings.push(finding)
    addTask(session, task(session, 'RULE_HIT', finding.title, finding.reason, finding.suggestion || '结合原文语境核验并记录处理依据。', { id: 'task-' + id, findingId: id, source: 'rule', location: finding.location }))
  })
}

function platformNeedsCheck(session, key) {
  const text = str(session.platforms[key])
  const previous = (session.platformRuleChecks || {})[key]
  return !!text.trim() && (!previous || previous.revision !== session.revision || previous.textHash !== hash(text))
}
function refreshPlatformChecks(session, invalidate) {
  if (invalidate) {
    session.findings.forEach((item) => { if (item.source === 'platform_rule') item.stale = true })
    session.manualTasks.forEach((item) => { if (item.source === 'platform_rule' || item.reasonCode === 'PLATFORM_RECHECK_REQUIRED') item.status = 'superseded' })
    session.platformRuleChecks = {}
  }
  Object.keys(PLATFORM_LABELS).forEach((key) => {
    if (!platformNeedsCheck(session, key)) {
      session.manualTasks.forEach((item) => { if (item.reasonCode === 'PLATFORM_RECHECK_REQUIRED' && item.platformKey === key) item.status = 'superseded' })
      return
    }
    session.needsRecheck = true
    addTask(session, task(session, 'PLATFORM_RECHECK_REQUIRED', '[' + PLATFORM_LABELS[key] + '] 平台稿需要规则复检', '这份平台稿尚未完成当前版本的独立规则检查，正文检查结果不能代替平台稿检查。', '对当前平台稿执行本地规则复检，并逐项处理其命中与事实核验。', { id: 'task-platform-recheck-' + key + '-v' + session.revision + '-' + hash(session.platforms[key]), source: 'platform_recheck', platformKey: key, location: { type: 'platformText', platformKey: key } }))
  })
}
function addPlatformRuleAnalysis(session, key, analysis) {
  session.findings.forEach((item) => { if (item.source === 'platform_rule' && item.platformKey === key) item.stale = true })
  session.manualTasks.forEach((item) => {
    if (item.platformKey === key && (item.source === 'platform_rule' || item.reasonCode === 'PLATFORM_RECHECK_REQUIRED')) item.status = 'superseded'
  })
  const run = (session.platformRuleRun || 0) + 1
  session.platformRuleRun = run
  session.platformRuleChecks[key] = { revision: session.revision, textHash: hash(session.platforms[key]), checkedAt: now(), analysis: clone(analysis) }
  analysis.violations.forEach((violation, index) => {
    const violationId = str(violation.violationId) || str(violation.id) || ('hit-' + index)
    const id = 'platform-rule-' + key + '-' + violationId + '-v' + session.revision + '-r' + run
    const riskLevel = LEVELS.indexOf(violation.riskLevel) >= 0 ? violation.riskLevel : 'medium'
    const location = { type: 'platformTextRange', platformKey: key, start: violation.start, end: violation.end }
    const finding = { id, violationId, source: 'platform_rule', platformKey: key, revision: session.revision, stale: false, title: '[' + PLATFORM_LABELS[key] + '] ' + (str(violation.categoryName) || '规则命中，需核验'), reason: str(violation.reason), quote: str(violation.matchedText), riskLevel, level: riskLevel, location, suggestion: str(violation.suggestion), lawRef: str(violation.lawRef) }
    session.findings.push(finding)
    addTask(session, task(session, 'PLATFORM_RULE_HIT', finding.title, finding.reason, finding.suggestion || '核对本平台稿的原句、语境和事实依据，必要时修改后复检。', { id: 'task-' + id, findingId: id, source: 'platform_rule', platformKey: key, quote: finding.quote, location }))
  })
}

function createSession(options) {
  const input = options || {}
  const timestamp = now()
  const asset = clone(input.asset || { type: 'text' })
  const modality = MODALITIES.indexOf(asset.type) >= 0 ? asset.type : 'text'
  const text = str(input.text)
  const session = {
    id: 'review-' + timestamp.replace(/\D/g, '') + '-' + hash(text + JSON.stringify(asset)),
    createdAt: timestamp, updatedAt: timestamp, scene: str(input.scene) || 'other', modality,
    originalText: text, draftText: text, asset, analysis: null,
    provider: { status: 'not_run', model: '', revision: null }, coverage: 'not_started', coverageDetails: {},
    findings: [], manualTasks: [], suggestions: [], platforms: { xhs: '', douyin: '', wechat: '' },
    events: [], confirmed: false, needsRecheck: false, revision: 1, analyzedRevision: 1, platformRuleChecks: {},
    mediaSourceUnchanged: modality !== 'text'
  }
  addRuleAnalysis(session, input.analysis)
  aiBaseline(session)
  mediaTasks(session)
  return event(session, 'session_created', { modality, scene: session.scene, dictionaryVersion: session.analysis && session.analysis.dictionaryVersion })
}

function validResult(result) {
  if (!result || typeof result !== 'object' || !str(result.model).trim()) return false
  if (['partial', 'completed_for_declared_scope'].indexOf(result.coverage) < 0) return false
  if (!Array.isArray(result.findings) || !Array.isArray(result.manualChecks) || !Array.isArray(result.suggestions)) return false
  if (!result.findings.every((item) => item && str(item.title).trim() && str(item.reason).trim() && LEVELS.indexOf(item.riskLevel) >= 0)) return false
  if (!result.manualChecks.every((item) => item && ['reasonCode', 'title', 'reason', 'action'].every((key) => str(item[key]).trim()))) return false
  if (!result.suggestions.every((item) => item && str(item.original).trim() && str(item.replacement).trim() && str(item.reason).trim())) return false
  if (result.extractedText !== undefined && typeof result.extractedText !== 'string') return false
  if (result.rewrittenText !== undefined && typeof result.rewrittenText !== 'string') return false
  if (result.platforms !== undefined && (!result.platforms || typeof result.platforms !== 'object' || ['xhs', 'douyin', 'wechat'].some((key) => result.platforms[key] !== undefined && typeof result.platforms[key] !== 'string'))) return false
  return true
}

function attachProvider(session, result) {
  if (!validResult(result)) return providerFailure(session, 'INVALID_RESULT', 'AI 返回结构未通过校验，已转人工核验。')
  const next = start(session)
  // An optional transport revision prevents a late response from approving a newer draft.
  if (result.revision !== undefined && result.revision !== next.revision) return error(next, 'STALE_PROVIDER_RESULT', 'AI 结果属于旧版本，未应用；请重新审查。')
  next.confirmed = false
  next.findings.forEach((finding) => { if (finding.source === 'ai') finding.stale = true })
  next.manualTasks.forEach((item) => {
    if (item.source === 'ai' || ['AI_NOT_RUN', 'AI_RECHECK_REQUIRED', 'AI_SERVICE_FAILED', 'AI_PARTIAL_COVERAGE'].indexOf(item.reasonCode) >= 0) item.status = 'superseded'
  })
  const run = (next.provider.run || 0) + 1
  const generated = !!(str(result.rewrittenText) || ['xhs', 'douyin', 'wechat'].some(key => str(result.platforms && result.platforms[key])) || (Array.isArray(result.suggestions) && result.suggestions.length))
  next.provider = {
    status: 'completed', model: result.model, promptVersion: str(result.promptVersion),
    revision: next.revision, run, summary: str(result.summary), usage: clone(result.usage || {}),
    rewrittenText: str(result.rewrittenText), extractedText: str(result.extractedText),
    lawContext: clone(result.lawContext || null),
    aiGenerated: generated,
    aiMetadata: generated ? { method: 'model-rewrite', provider: 'volcengine-ark', model: str(result.model), promptVersion: str(result.promptVersion), generatedAt: next.updatedAt } : null,
  }
  next.coverage = next.modality === 'text' ? result.coverage : 'partial'
  next.coverageDetails = clone(result.coverageDetails || {})
  if (next.modality === 'video' && result.assetMetadata && result.assetMetadata.hasAudio === false && next.coverageDetails.audio === 'not_applicable') {
    next.asset.hasAudio = false
    next.manualTasks.forEach((item) => { if (item.reasonCode === 'AUDIO_RECOGNITION_CHECK') item.status = 'superseded' })
  }
  if (next.modality !== 'text' && !next.originalText && str(result.extractedText).trim()) {
    // First extraction supplies the text view; it never claims the media was modified.
    next.originalText = result.extractedText
    next.draftText = result.extractedText
    next.extractionNeedsRuleCheck = true
    next.needsRecheck = true
    addTask(next, task(next, 'RECHECK_REQUIRED', '识别文本需运行规则复检', '媒体识别结果已形成文本，但尚未完成本地规则检查。', '对识别文本执行复检，并核对原件。'))
  }
  result.findings.forEach((item, index) => {
    const id = 'ai-' + (str(item.id) || index) + '-v' + next.revision + '-r' + run
    const finding = Object.assign({}, clone(item), { id, source: 'ai', revision: next.revision, stale: false, level: item.riskLevel })
    next.findings.push(finding)
    addTask(next, task(next, 'AI_FINDING', finding.title, finding.reason, str(finding.suggestion) || '对照原件与事实依据核验；记录修改或判定依据。', { id: 'task-' + id, findingId: id, source: 'ai', location: clone(item.location || '') }))
  })
  result.manualChecks.forEach((item, index) => {
    addTask(next, task(next, item.reasonCode, item.title, item.reason, item.action, { id: 'task-ai-manual-' + hash(item.reasonCode + item.title + JSON.stringify(item.location || '')) + '-' + index + '-v' + next.revision + '-r' + run, source: 'ai', location: clone(item.location || '') }))
  })
  next.suggestions.forEach((item) => { if (item.status === 'pending') item.status = 'superseded' })
  result.suggestions.forEach((item, index) => {
    next.suggestions.push(Object.assign({}, clone(item), { id: 'suggestion-' + (str(item.id) || index) + '-v' + next.revision + '-r' + run, source: 'ai', revision: next.revision, status: 'pending', decision: '' }))
  })
  if (str(result.rewrittenText).trim() && result.rewrittenText !== next.draftText) {
    next.suggestions.push({ id: 'suggestion-full-v' + next.revision + '-r' + run, source: 'ai', revision: next.revision, type: 'full_draft', original: next.draftText, replacement: result.rewrittenText, reason: 'AI 整稿改写，需人工逐项核对事实与保留信息。', status: 'pending', decision: '' })
  }
  const generatedPlatforms = result.platforms || {}
  ;['xhs', 'douyin', 'wechat'].forEach((key) => { if (typeof generatedPlatforms[key] === 'string') next.platforms[key] = generatedPlatforms[key] })
  if (Object.keys(generatedPlatforms).length) refreshPlatformChecks(next, true)
  if (Object.keys(generatedPlatforms).some((key) => str(generatedPlatforms[key]).trim())) {
    next.manualTasks.forEach((item) => { if (item.source === 'platform') item.status = 'superseded' })
    addTask(next, task(next, 'PLATFORM_DRAFT_CHECK', '核对三平台生成稿', '平台稿属于新生成的表达，生成成功不代表稿件已经审查或事实充分。', '逐一核对各平台稿与原素材、证据和平台要求；修改后重新核验。', { id: 'task-platform-check-v' + next.revision + '-r' + run, source: 'platform' }))
  }
  if (next.coverage === 'partial') {
    addTask(next, task(next, 'AI_PARTIAL_COVERAGE', '补充核验 AI 未覆盖范围', str(next.coverageDetails.note) || 'AI 只完成部分范围审查，未覆盖内容不能视为未发现风险。', '对照原素材核验未覆盖内容并记录具体范围。'))
  }
  next.manualTasks.forEach((item) => {
    if (item.source === 'coverage' && ['IMAGE_RECOGNITION_CHECK', 'AUDIO_RECOGNITION_CHECK', 'VIDEO_SAMPLING_GAP'].indexOf(item.reasonCode) >= 0) item.status = 'superseded'
  })
  mediaTasks(next)
  return event(next, 'provider_completed', { model: result.model, promptVersion: result.promptVersion, coverage: next.coverage, findingCount: result.findings.length, manualCheckCount: result.manualChecks.length, usage: result.usage || {} })
}

function providerFailure(session, code, message) {
  const next = start(session)
  next.confirmed = false
  next.provider = Object.assign({}, next.provider, { status: 'failed', code: str(code) || 'PROVIDER_FAILED', message: str(message) || 'AI 审查失败', revision: next.revision })
  next.coverage = next.coverage === 'not_started' ? 'not_started' : 'partial'
  next.manualTasks.forEach((item) => { if (item.reasonCode === 'AI_NOT_RUN') item.status = 'superseded' })
  const item = task(next, 'AI_SERVICE_FAILED', 'AI 审查失败，需人工核验', next.provider.message, '检查服务配置并重试；无法恢复时人工核验全部声明范围，记录依据。')
  const previous = next.manualTasks.find((part) => part.id === item.id)
  if (previous) Object.assign(previous, item)
  else addTask(next, item)
  return event(next, 'provider_failed', { code: next.provider.code, message: next.provider.message })
}

function decideTask(session, taskId, options) {
  const next = start(session)
  const input = options || {}
  const item = next.manualTasks.find((part) => part.id === taskId)
  if (!item || item.status === 'superseded') return error(next, 'TASK_NOT_CURRENT', '人工核验项已失效或不存在。')
  if (item.reasonCode === 'PLATFORM_RECHECK_REQUIRED') return error(next, 'TECHNICAL_RECHECK_REQUIRED', '平台稿必须执行规则复检，不能以人工备注替代检查。')
  if (DECISIONS.indexOf(input.decision) < 0) return error(next, 'INVALID_DECISION', '请选择有效的人工核验结论。')
  if (!str(input.note).trim() || !str(input.reviewer).trim()) return error(next, 'REVIEW_EVIDENCE_REQUIRED', '请填写核验人和具体依据；备注不能替代修改或待补证据。')
  item.decision = input.decision
  item.note = input.note.trim()
  item.reviewer = input.reviewer.trim()
  item.reviewedAt = now()
  item.reviewedRevision = next.revision
  item.status = input.decision === 'no_issue_found' || input.decision === 'not_applicable' ? 'resolved' : 'pending'
  next.confirmed = false
  return event(next, 'manual_decision', { taskId, decision: item.decision, status: item.status, note: item.note, reviewer: item.reviewer, reasonCode: item.reasonCode })
}

function invalidateDraft(next, text) {
  next.draftText = text
  next.revision += 1
  next.confirmed = false
  next.needsRecheck = true
  next.coverage = next.coverage === 'not_started' ? 'not_started' : 'partial'
  next.findings.forEach((finding) => { finding.stale = true })
  next.manualTasks.forEach((item) => {
    if (item.status === 'resolved') { item.status = 'pending'; item.decision = ''; item.note = ''; item.reviewer = '' }
  })
  if (next.provider.status === 'completed') next.provider.stale = true
  refreshPlatformChecks(next, true)
  addTask(next, task(next, 'RECHECK_REQUIRED', '修改后需要复检', '当前稿与上次审查版本不同，旧结论已失效。', '先复检规则与 AI，无法完成 AI 时人工核验当前版本。'))
  aiBaseline(next, 'AI_RECHECK_REQUIRED', '当前版本尚未完成 AI 审查；旧版本的 AI 结果不能用于放行当前稿。')
  if (next.modality !== 'text') {
    addTask(next, task(next, 'MEDIA_SOURCE_UNCHANGED', '文本修改未改变媒体原件', '当前只修改了识别文本或文字稿，原图片、音频或视频仍是原件，不能据此宣称原媒体已整改。', '上传修改后的新媒体重新建审查；若仅校正识别文本，必须对照原件核对并明确记录这一范围。'))
  }
}
function editDraft(session, text) {
  const next = start(session)
  if (typeof text !== 'string') return error(next, 'INVALID_TEXT', '当前稿必须为文本。')
  if (text === next.draftText) return next
  const previousText = next.draftText
  invalidateDraft(next, text)
  return event(next, 'draft_edited', { previousText, text, mediaSourceUnchanged: next.mediaSourceUnchanged })
}

function decideSuggestion(session, suggestionId, options) {
  const next = start(session)
  const input = options || {}
  const item = next.suggestions.find((part) => part.id === suggestionId)
  if (!item || item.status !== 'pending') return error(next, 'SUGGESTION_UNAVAILABLE', '建议不存在或已处理。')
  if (['accept', 'reject', 'edit'].indexOf(input.decision) < 0) return error(next, 'INVALID_DECISION', '请选择采纳、拒绝或编辑建议。')
  const replacement = input.decision === 'edit' ? str(input.replacement) : item.replacement
  if (input.decision !== 'reject') {
    const original = str(item.original)
    const first = original ? next.draftText.indexOf(original) : -1
    const duplicate = first >= 0 && next.draftText.indexOf(original, first + 1) >= 0
    if (first < 0 || duplicate) return error(next, 'REPLACEMENT_CONFLICT', duplicate ? '原句出现多次，无法唯一定位；请在当前稿中手动编辑。' : '原句已改变，建议无法安全定位；请手动编辑当前稿。', { suggestionId })
    if (item.type === 'full_draft' && item.revision !== next.revision) return error(next, 'STALE_SUGGESTION', '整稿建议来自旧版本，请重新生成。')
    if (input.decision === 'edit' && !replacement.trim()) return error(next, 'EMPTY_REPLACEMENT', '编辑后的替换内容不能为空。')
    const previousText = next.draftText
    const text = previousText.slice(0, first) + replacement + previousText.slice(first + original.length)
    if (text !== previousText) invalidateDraft(next, text)
    item.appliedReplacement = replacement
  }
  item.decision = input.decision
  item.status = input.decision === 'reject' ? 'rejected' : 'applied'
  item.note = str(input.note)
  item.decidedAt = now()
  return event(next, 'suggestion_decision', { suggestionId, decision: input.decision, original: item.original, replacement: item.appliedReplacement || '', note: item.note })
}

function recheckSession(session, analysis, platformAnalyses) {
  const next = start(session)
  if (!analysis || analysis.ok === false || !Array.isArray(analysis.violations)) return error(next, 'INVALID_RULE_ANALYSIS', '复检失败或返回无效，保留待复检状态。')
  next.confirmed = false
  next.findings.forEach((finding) => { if (finding.source === 'rule') finding.stale = true })
  next.manualTasks.forEach((item) => {
    if (item.source === 'rule' || item.reasonCode === 'RECHECK_REQUIRED') item.status = 'superseded'
  })
  // Avoid duplicate IDs on repeated checks of the same version.
  next.findings = next.findings.filter((item) => !(item.source === 'rule' && item.revision === next.revision))
  next.manualTasks = next.manualTasks.filter((item) => !(item.source === 'rule' && item.revision === next.revision))
  addRuleAnalysis(next, analysis)
  next.analyzedRevision = next.revision
  next.needsRecheck = false
  next.extractionNeedsRuleCheck = false
  next.platformRuleChecks = next.platformRuleChecks || {}
  const checkedPlatforms = []
  Object.keys(PLATFORM_LABELS).forEach((key) => {
    const result = platformAnalyses && platformAnalyses[key]
    if (!str(next.platforms[key]).trim() || !result || result.ok === false || !Array.isArray(result.violations)) return
    addPlatformRuleAnalysis(next, key, result)
    checkedPlatforms.push(key)
  })
  refreshPlatformChecks(next, false)
  return event(next, 'rules_rechecked', { dictionaryVersion: analysis.dictionaryVersion, findings: analysis.violations.length, providerStatus: next.provider.status, checkedPlatforms, pendingPlatforms: Object.keys(PLATFORM_LABELS).filter((key) => platformNeedsCheck(next, key)) })
}

function editPlatform(session, key, text) {
  const next = start(session)
  if (['xhs', 'douyin', 'wechat'].indexOf(key) < 0 || typeof text !== 'string') return error(next, 'INVALID_PLATFORM', '平台或稿件内容无效。')
  if (next.platforms[key] === text) return next
  const previousText = next.platforms[key]
  invalidateDraft(next, next.draftText)
  next.platforms[key] = text
  refreshPlatformChecks(next, false)
  addTask(next, task(next, 'PLATFORM_DRAFT_CHECK', '核对平台稿修改', '平台稿内容已修改，旧平台稿核验结论失效。', '逐一核验修改后的平台稿，确认事实、措辞和平台要求。', { source: 'platform' }))
  return event(next, 'platform_edited', { platform: key, previousText, text })
}

function deriveStatus(session) {
  const pendingCount = (session.manualTasks || []).filter((item) => item.status === 'pending').length
  const findingCount = (session.findings || []).filter((item) => !item.stale).length
  const needsRecheck = !!session.needsRecheck || session.analyzedRevision !== session.revision || Object.keys(PLATFORM_LABELS).some((key) => platformNeedsCheck(session, key))
  const canConfirm = pendingCount === 0 && !needsRecheck
  let label = needsRecheck ? '修改后待复检' : pendingCount ? '需人工核验' : '待人工确认'
  if (session.confirmed && session.confirmedRevision === session.revision && canConfirm) label = '已完成人工确认'
  return { label, pendingCount, findingCount, canConfirm, needsRecheck, coverageLabel: COVERAGE_LABELS[session.coverage] || COVERAGE_LABELS.not_started }
}
function confirmSession(session) {
  const next = start(session)
  const status = deriveStatus(next)
  if (!status.canConfirm) return error(next, 'CONFIRMATION_BLOCKED', '仍有待办、待补证据、待修改或待复检事项，不能确认完成。', status)
  next.confirmed = true
  next.confirmedRevision = next.revision
  next.confirmedAt = now()
  return event(next, 'session_confirmed', { coverage: next.coverage, revision: next.revision, providerStatus: next.provider.status, mediaSourceUnchanged: next.mediaSourceUnchanged })
}

function locationText(location) { return typeof location === 'string' ? location : JSON.stringify(location || {}) }
function toMarkdown(session) {
  const status = deriveStatus(session)
  const lines = [
    '# 言合审查报告', '',
    '- 审查编号：' + session.id,
    '- 状态：' + status.label,
    '- 素材类型：' + session.modality,
    '- 当前版本：' + session.revision,
    '- 覆盖范围：' + status.coverageLabel,
    '- AI 状态：' + session.provider.status + '；模型：' + (session.provider.model || '未调用'),
    '- 提示词版本：' + (session.provider.promptVersion || '未记录'),
    '- AI 生成方式：' + (session.provider.aiMetadata ? (session.provider.aiMetadata.method + '，生成时间 ' + session.provider.aiMetadata.generatedAt) : session.provider.aiGenerated ? '模型生成（元数据缺失）' : '本次无生成内容'),
    '- 生成时间：' + session.updatedAt,
    '- 未决事项：' + status.pendingCount,
    '- 说明：人工确认仅适用于本报告的版本与声明范围；不构成法律结论或平台发布保证。',
    '', '## 原素材', '', JSON.stringify(session.asset || {}),
    session.modality !== 'text' ? '注意：文字稿修改不会改变原媒体，原件未替换。' : '',
    '', '## 原文／首次识别文本', '', session.originalText || '（无可识别文本）',
    '', '## 当前文字稿', '', session.draftText || '（空）',
    '', '## 覆盖详情', '', JSON.stringify(session.coverageDetails || {}),
    '', '## 平台稿规则复检记录', '', JSON.stringify(session.platformRuleChecks || {}),
    '', '## 风险线索（保留旧版本）', ''
  ]
  session.findings.forEach((item) => {
    lines.push('- [' + (item.stale ? '旧版本' : '当前') + ' / ' + item.riskLevel + '] ' + item.title, '  - 原句：' + str(item.quote), '  - 原因：' + item.reason, '  - 位置：' + locationText(item.location), '  - 建议：' + str(item.suggestion))
  })
  if (!session.findings.length) lines.push('未记录风险线索；不代表内容合规或事实已核实。')
  lines.push('', '## 人工核验记录', '')
  session.manualTasks.forEach((item) => {
    lines.push('- [' + item.status + '] ' + item.title + '（' + item.reasonCode + '）', '  - 原因：' + item.reason, '  - 操作：' + item.action, '  - 位置：' + locationText(item.location), '  - 结论：' + (item.decision || '未处理'), '  - 核验人：' + (item.reviewer || '未记录'), '  - 依据／备注：' + (item.note || '未记录'))
  })
  lines.push('', '## 改写建议处理', '')
  if (session.provider.status === 'completed') lines.push('> AI 生成内容：以下改写建议由模型 ' + (session.provider.model || '未记录') + ' 生成，须人工核验；对外发布时保留“AI 生成”标识。', '')
  session.suggestions.forEach((item) => lines.push('- [' + (item.decision || 'pending') + '] ' + item.original + ' → ' + (item.appliedReplacement || item.replacement), '  - 原因：' + item.reason, '  - 备注：' + (item.note || '未记录')))
  lines.push('', '## 平台稿（需单独核验）', '')
  if (session.provider.status === 'completed') lines.push('> 以下平台稿由 AI 生成，事实与表述须逐项核验；对外发布时保留“AI 生成”标识。', '')
  lines.push('### 小红书', '', session.platforms.xhs || '（未生成）', '', '### 抖音', '', session.platforms.douyin || '（未生成）', '', '### 微信', '', session.platforms.wechat || '（未生成）', '', '## 操作留痕', '')
  session.events.forEach((item) => lines.push('- ' + item.at + ' / v' + item.revision + ' / ' + item.type + '：' + JSON.stringify(item.detail)))
  return lines.join('\n') + '\n'
}
function toJSON(session) { return JSON.stringify(session, null, 2) }

module.exports = { createSession, attachProvider, providerFailure, decideTask, decideSuggestion, editDraft, editPlatform, recheckSession, confirmSession, deriveStatus, toMarkdown, toJSON }
