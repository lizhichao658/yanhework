// 离线审计模型输出里的法条引用：可核对 / 已改号 / 未登记。
// 用法：node eval/citation-audit.mjs --raw eval/raw/live-50-t0 --out eval/report-citations.md
const fs = require('node:fs')
const path = require('node:path')
const { citationsIn } = require('../server/law-citations.cjs')
const registry = require('../server/law-registry.cjs')

const FIELDS = {
  findings: ['title', 'reason', 'suggestion'],
  manualChecks: ['title', 'reason', 'action']
}

function arg(name, fallback) {
  const i = process.argv.indexOf(name)
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback
}

const rawDir = path.resolve(arg('--raw', 'eval/raw/live-50-t0'))
const outFile = path.resolve(arg('--out', 'eval/report-citations.md'))
const rows = []
let citationTotal = 0
let registered = 0
let superseded = 0
let unregistered = 0
const byLaw = new Map()
const invalid = []

for (const file of fs.readdirSync(rawDir).filter((f) => f.endsWith('.json')).sort()) {
  const data = JSON.parse(fs.readFileSync(path.join(rawDir, file), 'utf8'))
  let perCase = 0
  for (const group of Object.keys(FIELDS)) {
    for (const item of data[group] || []) {
      for (const field of FIELDS[group]) {
        for (const c of citationsIn(item[field])) {
          citationTotal += 1
          perCase += 1
          const hit = registry.findByCitation(c.law, c.article)
          let status = 'unregistered'
          if (hit && hit.ok) status = 'registered'
          else if (hit && hit.superseded) status = 'superseded'
          if (status === 'registered') registered += 1
          else if (status === 'superseded') { superseded += 1; invalid.push({ file, group, id: item.id, field, raw: c.raw, status, hint: hit.superseded }) }
          else { unregistered += 1; invalid.push({ file, group, id: item.id, field, raw: c.raw, status }) }
          const key = c.law + ' ' + c.article
          byLaw.set(key, (byLaw.get(key) || 0) + 1)
        }
      }
    }
  }
  rows.push({ file, citations: perCase })
}

const pct = (n) => citationTotal ? ((n / citationTotal) * 100).toFixed(1) + '%' : '—'
const lines = []
lines.push('# 言合 · 模型输出法条引用审计')
lines.push('')
lines.push('- 数据：`' + path.basename(rawDir) + '`（' + rows.length + ' 例）')
lines.push('- 引用总数：' + citationTotal)
lines.push('- 可核对（登记表能解析）：' + registered + '（' + pct(registered) + '）')
lines.push('- 已改号：' + superseded + '（' + pct(superseded) + '）')
lines.push('- 未登记：' + unregistered + '（' + pct(unregistered) + '）')
lines.push('')
lines.push('> 口径：只审计模型原文中的“《法规》第X条”或“法规简称 第X条”；不判断引用是否切题，也不替代人工核验。' +
  ' 本次数据来自未注入 `lawContext` 的 50 例基线，因此“是否属于本次检索范围”一列无法评估。')
lines.push('')
lines.push('## 被引条款 Top 10')
lines.push('')
lines.push('| 引用 | 次数 |')
lines.push('| --- | --- |')
for (const [key, n] of [...byLaw.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)) lines.push('| ' + key + ' | ' + n + ' |')
lines.push('')
lines.push('## 不可核对引用')
lines.push('')
if (!invalid.length) lines.push('无。')
else {
  lines.push('| 用例 | 位置 | 引用 | 状态 | 提示 |')
  lines.push('| --- | --- | --- | --- | --- |')
  for (const item of invalid) lines.push('| ' + item.file.replace(/\.json$/, '') + ' | ' + item.group + '/' + (item.id || '-') + '/' + item.field + ' | ' + item.raw + ' | ' + item.status + ' | ' + (item.hint || '-') + ' |')
}
lines.push('')
lines.push('## 复现')
lines.push('')
lines.push('```bash')
lines.push('node eval/citation-audit.mjs --raw ' + path.relative(process.cwd(), rawDir).replace(/\\/g, '/') + ' --out ' + path.relative(process.cwd(), outFile).replace(/\\/g, '/'))
lines.push('```')

fs.writeFileSync(outFile, lines.join('\n') + '\n', 'utf8')
fs.writeFileSync(outFile.replace(/\.md$/, '.json'), JSON.stringify({ cases: rows.length, citationTotal, registered, superseded, unregistered, invalid, byLaw: Object.fromEntries(byLaw) }, null, 2), 'utf8')
console.log('citations:', citationTotal, 'registered:', registered, 'superseded:', superseded, 'unregistered:', unregistered)
console.log('written:', path.relative(process.cwd(), outFile))

