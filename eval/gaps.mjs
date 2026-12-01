// 从“规则层评测报告”生成漏检清单：说明规则能覆盖什么、模型需要补什么。
// 用法：node eval/gaps.mjs [--report eval/report-rules.json] [--out docs/eval-gaps.md]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')

function arg(name, fallback) {
  const i = process.argv.indexOf(name)
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback
}

const reportPath = path.resolve(root, arg('--report', 'eval/report-rules.json'))
const outPath = path.resolve(root, arg('--out', 'docs/eval-gaps.md'))
const casesPath = path.join(here, 'cases.json')

const dataset = JSON.parse(fs.readFileSync(casesPath, 'utf8'))
const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'))
const rowById = new Map(report.rows.map(row => [row.id, row]))

const positives = dataset.cases.filter(item => item.expected.length > 0)
const missed = positives.filter(item => {
  const row = rowById.get(item.id)
  return row && row.detected === false
})
const detected = positives.filter(item => {
  const row = rowById.get(item.id)
  return row && row.detected === true
})

const categoryStats = new Map()
for (const item of positives) {
  const categories = [...new Set(item.expected.map(e => e.category || '未分类'))]
  for (const category of categories) {
    if (!categoryStats.has(category)) categoryStats.set(category, { total: 0, missed: 0, ids: [] })
    const entry = categoryStats.get(category)
    entry.total += 1
    if (missed.includes(item)) {
      entry.missed += 1
      entry.ids.push(item.id)
    }
  }
}

const pct = n => (n * 100).toFixed(1) + '%'
const lines = []
lines.push('# 规则层漏检清单（评测补充材料）', '')
lines.push('- 数据：`eval/report-rules.json`（`node eval/run-eval.mjs --rules` 生成）')
lines.push('- 用例：' + positives.length + ' 条正例；规则检出 ' + detected.length + ' 条，未检出 ' + missed.length + ' 条')
lines.push('- 未检出的 ' + missed.length + ' 条案例共 ' + missed.reduce((n, item) => n + item.expected.length, 0) + ' 条标注，规则一条都未命中')
lines.push('- 口径：规则层单独运行，不含大模型；这里统计“规则完全没有产出线索”的案例，不代表模型也会漏')
lines.push('- 类别来自标注原文，未做同义词合并（如“功效医疗/功效宣称”“身份资质/资质背书”），便于回查标注。')
lines.push('', '## 规则未覆盖的类别（按案例数）', '')
lines.push('| 类别 | 出现案例 | 规则未检出 | 未检出案例 |')
lines.push('| --- | --- | --- | --- |')
for (const [category, entry] of [...categoryStats.entries()].sort((a, b) => b[1].missed - a[1].missed || b[1].total - a[1].total)) {
  lines.push('| ' + category + ' | ' + entry.total + ' | ' + entry.missed + ' | ' + (entry.ids.join('、') || '—') + ' |')
}

lines.push('', '## 漏检案例明细', '')
lines.push('| 用例 | 来源 | 标题 | 标注类别 | 标注数 | 规则线索数 |')
lines.push('| --- | --- | --- | --- | --- | --- |')
for (const item of missed) {
  const row = rowById.get(item.id)
  const categories = [...new Set(item.expected.map(e => e.category || '未分类'))].join('、')
  const title = (item.source && item.source.title) || item.id
  lines.push('| ' + item.id + ' | ' + (item.source ? item.source.type : '-') + ' | ' + title + ' | ' + categories + ' | ' + item.expected.length + ' | ' + (row ? row.findings : '-') + ' |')
}

lines.push('', '## 规则已检出的案例', '')
lines.push(detected.length ? detected.map(item => item.id).join('、') : '—')
lines.push('', '## 怎么用', '')
lines.push('- 对模型评测：这些案例用来检查模型是否补上规则漏掉的“疗效/身份/价格/无据数据”类线索，而不是重复规则已命中的绝对化用语。')
lines.push('- 对产品：规则未覆盖不代表没风险；结果页的“覆盖范围”必须提示本次只检查了已声明范围。')
lines.push('- 重新生成：`npm run eval:rules` 后再执行 `npm run eval:gaps`。')

fs.writeFileSync(outPath, lines.join('\n') + '\n', 'utf8')
console.log('written: ' + outPath)
console.log('positives=' + positives.length + ' detected=' + detected.length + ' missed=' + missed.length)
