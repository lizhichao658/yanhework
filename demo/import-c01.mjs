// 把 C01 的真实云端结果整理成离线演示夹具（不调用模型）。
// 用法：node demo/import-c01.mjs <C01-run.json>
// C01 不在仓库内（属于比赛提交材料），生成后的 demo/fixtures/c01.json 会提交。
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const source = process.argv[2]
if (!source) {
  console.error('usage: node demo/import-c01.mjs <C01-run.json>')
  process.exit(1)
}
const raw = JSON.parse(fs.readFileSync(source, 'utf8'))
const data = raw.data || raw
const provider = data.session.provider

const dictionary = JSON.parse(fs.readFileSync(new URL('../src/core/dictionary.json', import.meta.url), 'utf8'))
const byEntry = new Map(dictionary.entries.map((e) => [e.id, e]))
const { buildLawContext } = require('../server/law-context.cjs')

const DRAFT_START = '一、待发布稿'
const DRAFT_END = '二、事实资料'
const FACTS_END = '三、构造活动底稿'
const sourceText = data.session.originalText || data.text
const draft = sourceText.slice(sourceText.indexOf(DRAFT_START), sourceText.indexOf(DRAFT_END))
const facts = sourceText.slice(sourceText.indexOf(DRAFT_END), sourceText.indexOf(FACTS_END))
const text = (draft.split('\n').slice(1).join('\n') + '\n\n' + facts).trim()

const findings = data.findings.map((f) => {
  const entryId = String(f.violationId || '').split('@')[0]
  const entry = byEntry.get(entryId)
  return {
    id: f.id,
    title: f.title,
    reason: f.reason,
    riskLevel: f.riskLevel,
    quote: f.quote,
    locationHint: f.locationText || (f.location && f.location.label) || '',
    suggestion: f.suggestion,
    source: f.source,
    lawRef: entry ? entry.lawRef : f.lawRef || ''
  }
})

const violations = findings
  .filter((f) => f.source === 'rule' && f.lawRef)
  .map((f) => ({ lawRef: f.lawRef }))
const lawContext = buildLawContext(violations)

const manualChecks = data.manualTasks.map((t) => ({
  id: t.id,
  title: t.title,
  reason: t.reason,
  action: t.action,
  reasonCode: t.reasonCode,
  status: t.status,
  source: t.source
}))

const platforms = (data.platforms || []).map((p) => ({ key: p.key, label: p.label, text: p.text }))

const aiCount = findings.filter((f) => f.source === 'ai').length
const ruleCount = findings.filter((f) => f.source === 'rule').length
const usage = provider.usage || {}
const cost = ((usage.promptTokens || 0) * 0.8 + (usage.completionTokens || 0) * 2.7) / 1e6
const usageText =
  `${raw.elapsedSec || 51} 秒、输入 ${usage.promptTokens || 0} / 输出 ${usage.completionTokens || 0} tokens、约 ${cost.toFixed(5)} 元`
const result = {
  demoMode: 'replay',
  summary:
    `真实模型回放（2026-11-10，${provider.model} / ${provider.promptVersion}，${usageText}）：` +
    `模型返回 ${aiCount} 条语义线索与 9 项人工待办，叠加本地规则 ${ruleCount} 条（其中 4 条为事实资料中“非遗”正常引用的误报）；` +
    `共 ${findings.length} 条线索、${manualChecks.length} 项待办。回放不调用模型，规则引用已按 2025 修订后的登记表校正。`,
  findings,
  manualChecks,
  rewrittenText: provider.rewrittenText,
  platforms,
  lawContext,
  coverage: data.coverage || 'completed_for_declared_scope'
}

const fixture = {
  id: 'c01',
  scene: 'feiyi',
  label: 'C01 真实模型回放',
  text,
  result
}
const out = new URL('./fixtures/c01.json', import.meta.url)
fs.mkdirSync(path.dirname(fileURLToPath(out)), { recursive: true })
fs.writeFileSync(out, JSON.stringify(fixture, null, 2) + '\n', 'utf8')
console.log('written', fileURLToPath(out))
console.log(`text=${text.length} chars, findings=${findings.length} (ai ${aiCount}/rule ${ruleCount}), tasks=${manualChecks.length}, platforms=${platforms.length}, lawArticles=${(lawContext && lawContext.articles.length) || 0}`)
