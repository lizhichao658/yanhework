const MAX_QUESTION = 300
const MAX_TURNS = 10
const PROMPT_VERSION = 'chat-v1'
const object = value => value && typeof value === 'object' && !Array.isArray(value)
const str = value => typeof value === 'string' ? value : ''
function fail(message) { const error = new Error(message); error.code = 'INVALID_REQUEST'; throw error }
function validateInput(value) {
  if (!object(value) || !str(value.question).trim() || value.question.length > MAX_QUESTION) fail('请输入1—300字的问题。')
  const c = value.context
  if (!object(c) || !str(c.sessionId) || c.sessionId.length > 180 || typeof c.reviewStamp !== 'string' || c.reviewStamp.length > 180 || !Number.isInteger(c.revision) || c.revision < 1 ||
      !['laozihao', 'feiyi', 'other'].includes(c.scene) || !['text', 'image', 'audio', 'video'].includes(c.modality) ||
      typeof c.draftText !== 'string' || c.draftText.length > 3000 || typeof c.extractedText !== 'string' || c.extractedText.length > 1500 ||
      typeof c.summary !== 'string' || c.summary.length > 600 || !Array.isArray(c.findings) || c.findings.length > 6 || !c.findings.every(x => typeof x === 'string' && x.length <= 240) ||
      !Array.isArray(c.pending) || c.pending.length > 6 || !c.pending.every(x => typeof x === 'string' && x.length <= 160)) fail('本次审核上下文无效或过长，请分段审核后再提问。')
  if (!Number.isInteger(value.turn) || value.turn < 1 || value.turn > MAX_TURNS || !Array.isArray(value.history) || value.history.length > 6 ||
      !value.history.every(x => object(x) && ['user', 'assistant'].includes(x.role) && typeof x.text === 'string' && x.text.length <= 800)) fail('对话记录无效；每个案例最多10轮，请保存后新建审核。')
  const result = { question: value.question.trim(), turn: value.turn,
    context: { sessionId: c.sessionId, revision: c.revision, reviewStamp: c.reviewStamp, scene: c.scene, modality: c.modality, draftText: c.draftText, extractedText: c.extractedText, summary: c.summary, findings: c.findings.slice(), pending: c.pending.slice(), contextTruncated: true, auditState: ['completed','failed','not_run'].includes(c.auditState) ? c.auditState : 'not_run', analysisStale: c.analysisStale !== false },
    history: value.history.map(x => ({ role: x.role, text: x.text })) }
  if (JSON.stringify(result).length > 12000) fail('对话上下文过长，请缩短问题或先保存案例。')
  return result
}
function entries(session) { return Array.isArray(session.conversation) ? session.conversation.filter(object) : [] }
function reviewStamp(session) { const events = (session.events || []).filter(x => object(x) && !str(x.type).startsWith('chat_')); const last = events[events.length - 1]; return last ? String(last.id || events.length) : '' }
function makeInput(session, question) {
  const history = entries(session).filter(x => x.status === 'completed').slice(-3).flatMap(x => [{ role: 'user', text: str(x.question).slice(0, 800) }, { role: 'assistant', text: str(x.answer).slice(0, 800) }])
  return validateInput({ question, turn: entries(session).length + 1, history, context: {
    sessionId: session.id, revision: session.revision, reviewStamp: reviewStamp(session), scene: session.scene, modality: session.modality,
    draftText: session.draftText, auditState: session.provider.status, analysisStale: !!session.provider.stale, extractedText: str(session.provider.extractedText).slice(0, 1500), summary: str(session.provider.summary).slice(0, 600),
    findings: (session.findings || []).filter(x => !x.stale && x.status !== 'superseded').slice(0, 6).map(x => (str(x.title) + '：' + str(x.quote) + '；' + str(x.reason)).slice(0, 240)),
    pending: (session.manualTasks || []).filter(x => x.status === 'pending').slice(0, 6).map(x => (str(x.title) + '：' + str(x.action)).slice(0, 160))
  } })
}
function validateReply(value) {
  if (!object(value) || value.kind !== 'chat' || !str(value.model).trim() || value.promptVersion !== PROMPT_VERSION ||
      !str(value.answer).trim() || value.answer.length > 2400 || typeof value.proposedDraft !== 'string' || value.proposedDraft.length > 3000) {
    const error = new Error('对话返回无效或不完整，未应用任何修改。'); error.code = 'INVALID_AI_OUTPUT'; throw error
  }
  return value
}
function recordReply(session, input, reply) {
  validateReply(reply)
  if (session.id !== input.context.sessionId || entries(session).length >= MAX_TURNS) fail('案例已经切换或达到对话上限，未应用结果。')
  const next = JSON.parse(JSON.stringify(session)); const at = new Date().toISOString()
  const item = { id: 'chat-' + (entries(next).length + 1), status: 'completed', question: input.question, answer: reply.answer, proposedDraft: reply.proposedDraft, model: reply.model, promptVersion: reply.promptVersion, basisRevision: input.context.revision, basisReviewStamp: input.context.reviewStamp, basisText: input.context.draftText, createdAt: at, appliedAt: '' }
  next.conversation = entries(next).concat(item); next.updatedAt = at
  next.events.push({ id: 'event-' + (next.events.length + 1), at, type: 'chat_completed', revision: next.revision, detail: { chatId: item.id, basisRevision: item.basisRevision, model: item.model, promptVersion: item.promptVersion } })
  return next
}
function canApply(session, item) { return !!item && item.status === 'completed' && !item.appliedAt && !!str(item.proposedDraft).trim() && item.basisRevision === session.revision && item.basisText === session.draftText && item.basisReviewStamp === reviewStamp(session) }
module.exports = { MAX_QUESTION, MAX_TURNS, PROMPT_VERSION, validateInput, validateReply, makeInput, recordReply, canApply, entries }
