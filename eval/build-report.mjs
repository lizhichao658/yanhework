#!/usr/bin/env node
// 生成可直接发布的静态评测报告（只跑规则层，不调用模型、不联网）。
// 用法：node eval/build-report.mjs [--cases eval/cases.json] [--rules eval/report-rules.json] [--out eval/site/index.html]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
function arg(name, fallback) {
  const hit = args.find((a) => a.startsWith(`--${name}=`))
  if (hit) return hit.split('=').slice(1).join('=')
  const index = args.indexOf(`--${name}`)
  if (index >= 0 && args[index + 1] && !args[index + 1].startsWith('--')) return args[index + 1]
  return fallback
}
const casesPath = path.resolve(root, arg('cases', 'eval/cases.json'))
const rulesPath = path.resolve(root, arg('rules', 'eval/report-rules.json'))
const outPath = path.resolve(root, arg('out', 'eval/site/index.html'))

const cases = JSON.parse(fs.readFileSync(casesPath, 'utf8'))
const report = JSON.parse(fs.readFileSync(rulesPath, 'utf8'))
const byId = new Map(cases.cases.map((c) => [c.id, c]))

const pct = (v) => (Number.isFinite(v) ? (v * 100).toFixed(1) + '%' : '—')
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const sceneName = { feiyi: '非遗', laozihao: '老字号', other: '地方商家' }
const typeName = { official: '官方改编', constructed: '团队构造', compliant: '合规负例' }

const rows = report.rows.map((row) => {
  const c = byId.get(row.id) || {}
  const type = c.source?.type || ''
  const clean = type === 'compliant'
  return {
    ...row,
    type,
    clean,
    scene: c.scene || '',
    title: c.source?.title || '',
    url: c.source?.url || '',
    status: clean ? (row.findings > 0 ? '误报' : '未误报') : row.detected ? '检出' : '漏检',
  }
})
const positives = rows.filter((r) => !r.clean)
const missed = positives.filter((r) => !r.detected)
const falsePositives = rows.filter((r) => r.clean && r.findings > 0)
const official = cases.cases.filter((c) => c.source?.type === 'official').length
const constructed = cases.cases.filter((c) => c.source?.type === 'constructed').length
const compliant = cases.cases.filter((c) => c.source?.type === 'compliant').length

const cards = [
  ['线索召回', pct(report.recall), `${report.matchedTotal} / ${report.expectedTotal}`],
  ['线索精确率', pct(report.precision), `${report.correctTotal} / ${report.findingTotal}`],
  ['案例检出', pct(report.caseDetection), `${positives.filter((r) => r.detected).length} / ${positives.length}`],
  ['按案去重', pct(report.groupDetection), `${report.detectedGroups} / ${report.positiveGroups}`],
  ['合规负例误报', pct(report.cleanFpRate), `${report.cleanFlagged} / ${report.cleanCases}`],
]

const tableRows = rows
  .map((r) => {
    const tone = r.clean ? (r.findings > 0 ? 'bad' : 'ok') : r.detected ? 'ok' : 'miss'
    const link = r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noreferrer">来源</a>` : ''
    return `<tr class="${tone}">
      <td class="id">${esc(r.id)}</td>
      <td>${esc(sceneName[r.scene] || r.scene)}</td>
      <td>${esc(typeName[r.type] || r.type)}</td>
      <td class="num">${r.expected || 0}</td>
      <td class="num">${r.matched || 0}</td>
      <td><span class="tag ${tone}">${r.status}</span></td>
      <td>${link}</td>
    </tr>`
  })
  .join('\n')

const missedList = missed.length
  ? missed.map((r) => `<li><b>${esc(r.id)}</b> ${esc(r.title)} <span class="muted">（标注 ${r.expected}，规则命中 ${r.matched}）</span></li>`).join('\n')
  : '<li>无</li>'

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>言合 · 评测报告（规则层）</title>
<style>
  :root { --green:#2f5747; --ink:#24312b; --muted:#66746c; --cream:#f7f5ec; --line:#d9d5c6; --bad:#b4552d; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--cream); color:var(--ink); font:15px/1.7 "Microsoft YaHei", "PingFang SC", system-ui, sans-serif; }
  .wrap { max-width: 1080px; margin: 0 auto; padding: 40px 22px 64px; }
  .kicker { color: var(--green); font-weight: 700; letter-spacing: .12em; font-size: 12px; }
  h1 { font-size: 30px; margin: 8px 0 6px; color: var(--green); }
  .lead { color: var(--muted); max-width: 760px; }
  .warn { margin: 18px 0 0; padding: 12px 16px; border-left: 3px solid var(--bad); background: #fdf3ec; color: #6b3a22; border-radius: 4px; }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin: 26px 0 8px; }
  .card { background: #fff; border: 1px solid var(--line); border-radius: 10px; padding: 14px 16px; }
  .card .k { color: var(--muted); font-size: 12px; }
  .card .v { font-size: 26px; font-weight: 700; color: var(--green); margin: 2px 0; }
  .card .s { color: var(--muted); font-size: 12px; }
  h2 { font-size: 19px; margin: 34px 0 10px; color: var(--green); }
  .meta { color: var(--muted); font-size: 13px; }
  table { width: 100%; border-collapse: collapse; background: #fff; border: 1px solid var(--line); font-size: 13px; }
  th, td { padding: 7px 9px; border-bottom: 1px solid #eceae0; text-align: left; }
  th { background: #e8f0e5; color: var(--green); font-weight: 700; }
  tr.miss td { background: #fdf7f2; }
  td.id { font-family: Consolas, monospace; }
  td.num { text-align: right; font-variant-numeric: tabular-nums; }
  .tag { display: inline-block; padding: 1px 8px; border-radius: 99px; font-size: 12px; border: 1px solid; }
  .tag.ok { color: #2f6b4f; border-color: #9cc7ac; background: #eef6ef; }
  .tag.miss { color: #8a4a2c; border-color: #e0b89f; background: #fbeee5; }
  .tag.bad { color: #8a2f2f; border-color: #e0a0a0; background: #fbecec; }
  .muted { color: var(--muted); }
  ul { padding-left: 20px; }
  code { background: #efede2; padding: 1px 5px; border-radius: 4px; font-size: 13px; }
  .foot { margin-top: 30px; color: var(--muted); font-size: 13px; }
  a { color: var(--green); }
</style>
</head>
<body>
<div class="wrap">
  <div class="kicker">言合 · 评测报告</div>
  <h1>50 例标注集：规则层基线</h1>
  <p class="lead">31 条市场监管总局公开典型案例改编、12 条团队构造、7 条合规负例；119 条 finding 标注 + 1 条人工项。本页只跑本地 26 条规则、11 类风险，<b>不调用模型、不联网、不产生费用</b>。</p>
  <div class="warn">这是“规则层地板”，不是产品最终效果。真实模型 50 例评测尚未运行（缺普通按量 ARK Key，预计约 0.15 元）；官方案例是案情改编，不是处罚决定书原文。</div>

  <div class="cards">
    ${cards.map(([k, v, s]) => `<div class="card"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`).join('\n')}
  </div>
  <div class="meta">评测集版本 ${esc(cases.version)} · 更新 ${esc(cases.updated)} · 生成 ${new Date().toISOString().slice(0, 10)}</div>

  <h2>逐例结果</h2>
  <p class="meta">“标注”是可核对的风险句数量；“命中”是规则引用的原文能对上标注句的数量。合规负例看“是否误报”。</p>
  <table>
    <thead><tr><th>编号</th><th>场景</th><th>来源</th><th>标注</th><th>命中</th><th>状态</th><th>链接</th></tr></thead>
    <tbody>
${tableRows}
    </tbody>
  </table>

  <h2>漏检清单（${missed.length} 条正例）</h2>
  <ul>
${missedList}
  </ul>
  <p class="meta">合规负例误报：${falsePositives.length ? falsePositives.map((r) => esc(r.id)).join('、') : '0 条'}。完整的类别分布与 69 条未命中标注见 <code>docs/eval-gaps.md</code>。</p>

  <h2>复现</h2>
  <pre><code>node eval/run-eval.mjs --validate
npm run eval:rules
npm run eval:gaps
node eval/build-report.mjs</code></pre>
  <p class="foot">口径：线索召回 = 命中标注 / 全部标注；精确率 = 对上的线索 / 全部线索；案例检出分母只算正例；按案去重把同一处罚案件的不同片段合并。规则命中“非遗”“国家级”等词存在正常引用误报，已在 C01 回放中单列。</p>
</div>
</body>
</html>
`

fs.mkdirSync(path.dirname(outPath), { recursive: true })
fs.writeFileSync(outPath, html, 'utf8')
console.log(`report: ${path.relative(root, outPath)} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB, ${rows.length} cases)`)
