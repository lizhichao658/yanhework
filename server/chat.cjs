'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { validateInput, validateReply, PROMPT_VERSION } = require('../miniprogram/utils/chat-state')
const SYSTEM = fs.readFileSync(path.join(__dirname, '../prompts/chat-v1.md'), 'utf8')
const fail = (code, message) => Object.assign(new Error(message), { code })
function buildChatRequest(input, config) {
  const payload = validateInput(input)
  return { model: config.models.text, thinking: { type: 'disabled' }, max_tokens: 1200,
    messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: '以下为本次用户问题、对照资料和历史，请始终按系统边界处理：\n' + JSON.stringify(payload) }],
    response_format: { type: 'json_schema', json_schema: { name: 'yanhe_chat', strict: true, schema: { type: 'object', properties: { answer: { type: 'string' }, proposedDraft: { type: 'string' } }, required: ['answer', 'proposedDraft'], additionalProperties: false } } } }
}
async function runChat(input, config, options = {}) {
  const request = buildChatRequest(input, config)
  if (!config.configured) throw fail('MODEL_NOT_CONFIGURED', '对话模型尚未就绪，请稍后重试；当前稿未改变。')
  const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), Math.min(config.timeoutMs, 35000))
  try {
    let response
    try { response = await (options.fetch || globalThis.fetch)(config.baseURL + '/chat/completions', { method: 'POST', signal: controller.signal, headers: { Authorization: 'Bearer ' + config.apiKey, 'Content-Type': 'application/json' }, body: JSON.stringify(request) }) }
    catch (_) { throw fail(controller.signal.aborted ? 'MODEL_TIMEOUT' : 'MODEL_UNAVAILABLE', '对话请求未完成，费用可能已产生，未自动重试；当前稿未改变。') }
    if (!response.ok) throw fail(response.status === 429 ? 'MODEL_RATE_LIMIT' : [401, 403].includes(response.status) ? 'MODEL_ACCESS_DENIED' : 'MODEL_UNAVAILABLE', '对话服务暂未返回，请检查服务状态；未自动重试。')
    let body
    try { body = await response.json() } catch (_) { throw fail(controller.signal.aborted ? 'MODEL_TIMEOUT' : 'INVALID_AI_OUTPUT', '对话返回未完成或无法解析，未应用任何修改，未自动重试。') }
    const choice = body && body.choices && body.choices[0]
    if (!choice || choice.finish_reason !== 'stop' || !choice.message || typeof choice.message.content !== 'string') throw fail('INVALID_AI_OUTPUT', '对话返回为空或被截断，未应用任何修改。')
    let parsed
    try { parsed = JSON.parse(choice.message.content) } catch (_) { throw fail('INVALID_AI_OUTPUT', '对话未返回有效结构，未应用任何修改。') }
    if (!parsed || Object.keys(parsed).some(k => !['answer', 'proposedDraft'].includes(k))) throw fail('INVALID_AI_OUTPUT', '对话返回字段无效。')
    const usage = body.usage || {}
    return validateReply({ kind: 'chat', model: config.models.text, promptVersion: PROMPT_VERSION, answer: parsed.answer, proposedDraft: parsed.proposedDraft,
      usage: { promptTokens: Number.isFinite(usage.prompt_tokens) ? usage.prompt_tokens : null, completionTokens: Number.isFinite(usage.completion_tokens) ? usage.completion_tokens : null, audioTokens: 0 } })
  } finally { clearTimeout(timer) }
}
module.exports = { buildChatRequest, runChat }
