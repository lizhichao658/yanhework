const { deriveStatus } = require('./review-workflow')

const TITLE = '言合内容审核报告'
const MODALITIES = { text: '文字', image: '图片', audio: '音频', video: '视频' }
const SCENES = { laozihao: '老字号', feiyi: '非遗', other: '地方商家' }
const PLATFORMS = { xhs: '小红书', douyin: '抖音', wechat: '微信' }
const LEVELS = { high: '高风险', medium: '中风险', low: '低风险' }
const DECISIONS = { no_issue_found: '核验后未发现问题', change_required: '需要修改', evidence_required: '仍需补充依据', not_applicable: '不适用于本素材' }

function str(value) { return typeof value === 'string' ? value : '' }
function list(value) { return Array.isArray(value) ? value : [] }
function active(item) { return item && ['superseded', 'cancelled', 'canceled'].indexOf(item.status) < 0 }
// Only descriptive fields enter the report. Asset encodings, paths and event
// payloads are deliberately never serialized into the reading copy.
function human(value) {
  return str(value).replace(/data:[^\s,]+,[a-zA-Z0-9+/=_-]+/g, '（素材编码已省略）')
    .replace(/(?:file|wxfile):\/\/[^\s；，。]+/gi, '（文件路径已省略）')
    .replace(/[a-zA-Z]:[\\/][^\s；，。]+/g, '（文件路径已省略）')
}
function dateText(value) {
  const date = new Date(value)
  if (!value || isNaN(date.getTime())) return '未记录'
  // Session timestamps are UTC. Format explicitly in the user's China time.
  const china = new Date(date.getTime() + 8 * 60 * 60 * 1000)
  return china.getUTCFullYear() + '年' + (china.getUTCMonth() + 1) + '月' + china.getUTCDate() + '日 ' +
    String(china.getUTCHours()).padStart(2, '0') + ':' + String(china.getUTCMinutes()).padStart(2, '0') + '（北京时间）'
}
function locationText(value) {
  if (!value) return ''
  if (typeof value === 'string') return human(value)
  if (typeof value !== 'object') return ''
  if (str(value.label)) return human(value.label)
  const prefix = PLATFORMS[value.platformKey] ? PLATFORMS[value.platformKey] + '稿' : '正文'
  if (Number.isFinite(value.startSeconds)) return value.startSeconds + '—' + (Number.isFinite(value.endSeconds) ? value.endSeconds : value.startSeconds) + ' 秒（候选定位，需对照原件）'
  if (Number.isFinite(value.start)) return prefix + '位置 ' + value.start + '—' + (Number.isFinite(value.end) ? value.end : value.start)
  return PLATFORMS[value.platformKey] ? prefix : '整件素材'
}
function taskResult(item) {
  const state = item.status === 'resolved' ? '已核验' : '待核验'
  const parts = ['处理：' + state + (DECISIONS[item.decision] ? '／' + DECISIONS[item.decision] : '')]
  const location = locationText(item.location)
  if (location) parts.push('位置：' + location)
  if (item.note) parts.push('依据／备注：' + human(item.note))
  else if (item.status === 'resolved') parts.push('依据／备注：未记录')
  if (item.reviewer) parts.push('核验人：' + human(item.reviewer))
  else if (item.status === 'resolved') parts.push('核验人：未记录')
  return parts.join('；')
}
function hash(value) {
  let out = 2166136261
  for (let i = 0; i < value.length; i++) out = Math.imul(out ^ value.charCodeAt(i), 16777619)
  return (out >>> 0).toString(36)
}

function buildSummary(input) {
  const session = input || {}
  const provider = session.provider || {}
  const tasks = list(session.manualTasks).filter(active)
  const platforms = session.platforms || {}
  const normalized = Object.assign({}, session, { manualTasks: tasks, findings: list(session.findings), platforms })
  const status = deriveStatus(normalized)
  const providerOld = !!provider.stale || (provider.status === 'completed' && provider.revision !== session.revision)
  const findings = list(session.findings).filter(item => active(item) && !item.stale && !(item.source === 'ai' && providerOld))
  const paragraphs = []
  function add(text, style, bold) {
    const paragraph = { text: String(text), style: style || 'Normal' }
    if (bold) paragraph.bold = true
    paragraphs.push(paragraph)
  }

  add('状态：' + status.label + '；待核验 ' + status.pendingCount + ' 项；当前风险线索 ' + findings.length + ' 项', 'Normal', true)
  add('覆盖范围：' + status.coverageLabel)
  if (provider.status === 'failed') add('AI 审查失败，未完成本次分析；请重新审查，或完成人工核验并记录依据。')
  if (providerOld) add('AI 结果属于旧版本，不能作为当前稿的审查结论；当前版本仍需重新审查或人工核验。')
  else if (provider.status !== 'failed' && provider.status !== 'completed') add('AI 尚未运行或未完成，当前仅有本地规则初筛；语义、事实与素材内容仍需核验。')
  else if (provider.status === 'completed') add('AI 已返回当前版本分析，模型结果仍需结合事实依据与人工核验。')
  if (status.needsRecheck) add('当前文字或平台稿尚未完成规则复检；旧检查结果不能代替当前版本复检。')
  if (session.modality && session.modality !== 'text') add('媒体原件未由本工具修改；修改文字稿不会改变原图片、音频或视频，须对照原件核验。')
  const details = session.coverageDetails || {}
  if (details.sampled || details.visual === 'sampled') add('视频采用画面采样，不能视为全片逐帧覆盖；采样外画面、音轨和音画一致性仍需核验。')
  else if (details.audio === 'not_verified') add('音轨尚未验证可读取，声音内容仍需人工试听核验。')
  if (session.coverage === 'partial' && human(details.note)) add('覆盖提示：' + human(details.note))
  add('编号：' + (human(session.id) || '未记录') + '；版本：' + (Number.isFinite(session.revision) ? session.revision : '未记录') + '；更新时间：' + dateText(session.updatedAt || session.createdAt), 'Caption')
  add('素材：' + (MODALITIES[session.modality] || '未记录') + '；场景：' + (SCENES[session.scene] || '未记录'), 'Caption')

  add('当前稿', 'Heading1')
  add(str(session.draftText) || '（无文字稿，请对照媒体原件核验）')

  add('风险与人工核验', 'Heading1')
  if (!findings.length) add('当前未记录风险线索，不代表内容合规或事实已核实。')
  const handled = new Set()
  let index = 0
  findings.forEach(finding => {
    index += 1
    add(index + ' ' + (LEVELS[finding.riskLevel || finding.level] || '待定风险') + ' ' + (human(finding.title) || '风险线索'), 'Heading2')
    if (finding.quote) add('原句：' + human(finding.quote))
    const info = []
    if (finding.reason) info.push('原因：' + human(finding.reason))
    if (finding.suggestion) info.push('建议：' + human(finding.suggestion))
    if (finding.lawRef) info.push('参考依据：' + human(finding.lawRef))
    if (info.length) add(info.join('；'))
    const related = tasks.filter(item => item.findingId && item.findingId === finding.id)
    if (!related.length) {
      const location = locationText(finding.location)
      add('处理：未记录人工核验结论' + (location ? '；位置：' + location : ''))
    }
    related.forEach(item => {
      handled.add(item)
      const extra = []
      if (item.reason && item.reason !== finding.reason) extra.push('核验补充：' + human(item.reason))
      if (item.action && item.action !== finding.suggestion) extra.push('操作：' + human(item.action))
      if (extra.length) add(extra.join('；'))
      add(taskResult(item))
    })
  })
  tasks.filter(item => !handled.has(item)).forEach(item => {
    index += 1
    add(index + ' ' + (human(item.title) || '人工核验事项'), 'Heading2')
    const info = []
    if (item.reason) info.push('原因：' + human(item.reason))
    if (item.action) info.push('操作：' + human(item.action))
    if (info.length) add(info.join('；'))
    add(taskResult(item))
  })
  if (!tasks.length) add('暂无待处理的人工核验项；人工确认仅适用于本版本与声明范围。')

  add('改写与平台稿', 'Heading1')
  const suggestions = list(session.suggestions).filter(active)
  const generated = Object.keys(PLATFORMS).filter(key => str(platforms[key]).trim())
  const aiSuggestions = suggestions.filter(item => item.source === 'ai')
  const aiMarked = !!((provider.status === 'completed') && (generated.length || aiSuggestions.length))
  if (aiMarked) {
    const meta = provider.aiMetadata
    add('AI 生成内容标识：本节的改写建议与平台稿由 AI 生成（模型：' + human(provider.model || '未记录') + '；提示词：' + human(provider.promptVersion || '未记录') + (meta && meta.generatedAt ? '；生成时间：' + human(String(meta.generatedAt)) : '') + '）。对外发布时应保留“AI 生成”标识，并完成人工核验；标识不代表内容已合规。', 'Caption')
  }
  const counts = { accept: 0, edit: 0, reject: 0, pending: 0 }
  suggestions.forEach(item => {
    if (Object.prototype.hasOwnProperty.call(counts, item.decision) && item.decision !== 'pending') counts[item.decision] += 1
    else if (item.status === 'pending') counts.pending += 1
    else if (item.status === 'rejected') counts.reject += 1
    else if (item.status === 'applied') counts.accept += 1
  })
  add('改写建议：采纳 ' + counts.accept + ' 项；编辑后采纳 ' + counts.edit + ' 项；否决 ' + counts.reject + ' 项；待处理 ' + counts.pending + ' 项' + (aiSuggestions.length ? '；其中 AI 生成建议 ' + aiSuggestions.length + ' 项，须逐项核验' : '') + '。')
  if (!generated.length) add('平台稿：尚未生成。')
  else {
    add('已生成的平台：' + generated.map(key => PLATFORMS[key]).join('、') + '。')
    generated.forEach(key => {
      const check = (session.platformRuleChecks || {})[key]
      const checked = check && check.revision === session.revision && check.textHash === hash(platforms[key]) && check.analysis && check.analysis.ok !== false && Array.isArray(check.analysis.violations)
      add((aiMarked ? '【AI 生成】' : '') + PLATFORMS[key] + '稿：' + (checked ? '已完成当前版本规则复检，命中 ' + check.analysis.violations.length + ' 项' : '待完成当前版本规则复检') + '；事实与表述须结合人工核验记录确认。')
    })
    if (providerOld) add('平台稿沿用已有生成结果，尚不能视为当前版本已完成 AI 审查。')
  }
  const conversation = list(session.conversation)
  if (conversation.length) {
    add('问问言合对话记录', 'Heading1')
    add('已完成 ' + conversation.length + ' 轮；已人工应用 ' + conversation.filter(item => item.appliedAt).length + ' 份改稿。对话不代表重新审核通过，完整问题、回复与建议稿见 JSON。')
    conversation.slice(-2).forEach(item => add('提问：' + human(item.question).slice(0, 100) + '；处理：' + (item.appliedAt ? '已由用户应用，需对照当前复检与核验记录' : '仅供参考，未应用') + '；模型：' + human(item.model) + '；提示词：' + human(item.promptVersion), 'Caption'))
  }
  add('完整历史、原始字段与三平台全文见完整 JSON。报告不构成法律结论或平台发布保证。', 'Caption')

  return { title: TITLE, paragraphs, text: [TITLE].concat(paragraphs.map(item => item.text)).join('\n\n') + '\n', createdAt: new Date().toISOString() }
}

module.exports = { buildSummary }
