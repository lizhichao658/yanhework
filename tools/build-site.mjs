#!/usr/bin/env node
// 组装 GitHub Pages 静态站点：落地页 + 离线演示 + 规则层评测报告 + 能力边界 PDF。
// 用法：node tools/build-site.mjs
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { renderMarkdown } from './md-page.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const site = path.join(root, '_site')

fs.rmSync(site, { recursive: true, force: true })
fs.mkdirSync(site, { recursive: true })

// 1) 规则层报告：先重算，再渲染
execFileSync(process.execPath, ['eval/run-eval.mjs', '--rules', '--out', 'eval/report-rules.md'], { cwd: root, stdio: 'inherit' })
execFileSync(process.execPath, ['eval/build-report.mjs', '--rules', 'eval/report-rules.json', '--out', '_site/eval/index.html'], { cwd: root, stdio: 'inherit' })

// 1b) 候选词条模拟（不调用模型）
execFileSync(process.execPath, ['eval/simulate-candidates.cjs'], { cwd: root, stdio: 'inherit' })
fs.mkdirSync(path.join(site, 'eval'), { recursive: true })
fs.writeFileSync(
  path.join(site, 'eval', 'candidates.html'),
  renderMarkdown(fs.readFileSync(path.join(root, 'eval', 'report-candidates.md'), 'utf8').replace(/^#\s+.*\n+/, ''), {
    title: '候选词条模拟（不调用模型）',
    subtitle: '7 条候选规则对 50 例标注集的召回增益与合规负例误报；候选未进入生产词库。',
  }),
  'utf8',
)

// 2) 离线演示
fs.cpSync(path.join(root, 'demo'), path.join(site, 'demo'), { recursive: true })

// 3) 能力边界 PDF（存在才复制）
const pdf = path.join(root, 'docs', 'capability-boundary.pdf')
if (fs.existsSync(pdf)) fs.copyFileSync(pdf, path.join(site, 'capability-boundary.pdf'))

// 4) 落地页
const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>言合 · 评审材料</title>
<style>
  :root { --green:#2f5747; --cream:#f7f5ec; --ink:#24312b; --muted:#66746c; --line:#d9d5c6; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--cream); color:var(--ink); font:15px/1.7 "Microsoft YaHei", "PingFang SC", system-ui, sans-serif; }
  .wrap { max-width: 920px; margin: 0 auto; padding: 64px 22px; }
  .seal { width:56px; height:56px; border-radius:10px; background:var(--green); color:#f2efe2; display:flex; align-items:center; justify-content:center; font-size:26px; font-weight:700; }
  h1 { font-size: 34px; color: var(--green); margin: 18px 0 8px; }
  .lead { color: var(--muted); max-width: 680px; }
  .grid { display:grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 14px; margin-top: 30px; }
  a.card { display:block; background:#fff; border:1px solid var(--line); border-radius:12px; padding:18px 20px; text-decoration:none; color:inherit; transition: transform .15s ease; }
  a.card:hover { transform: translateY(-2px); border-color:#b9c9b9; }
  .card .t { font-size:17px; font-weight:700; color:var(--green); }
  .card .d { color:var(--muted); font-size:13px; margin-top:4px; }
  .stats { display:flex; flex-wrap:wrap; gap:10px 34px; margin:28px 0 0; padding:16px 0; border-top:1px solid var(--line); border-bottom:1px solid var(--line); }
  .stat { color:var(--muted); font-size:13px; }
  .stat b { display:block; color:var(--green); font-size:22px; line-height:1.3; }
  .live { margin:16px 0 0; padding:14px 16px; border-left:4px solid #b4552d; background:#fbf6ef; color:var(--ink); font-size:13.5px; line-height:1.7; }
  .live b { color:var(--green); }
  h2 { font-size:18px; color:var(--green); margin:30px 0 8px; }
  ol { margin:0; padding-left:22px; color:var(--ink); }
  ol li { margin:6px 0; }
  .note { margin-top: 30px; color:var(--muted); font-size:13px; }
  code { background:#efede2; padding:1px 5px; border-radius:4px; }
</style>
</head>
<body>
<div class="wrap">
  <div class="seal">言</div>
  <h1>言合 · 评审材料</h1>
  <p class="lead">老字号、非遗项目与地方商家的发布前内容自检工作台。这里放的是评委可以直接打开的静态材料：不登录、不调用模型、不产生费用。</p>

  <div class="grid">
    <a class="card" href="demo/index.html?sample=0">
      <div class="t">离线评审演示 →</div>
      <div class="d">点开即看 C01 真实模型回放（2026-11-10，51 秒 / 0.008 元 / 12 条线索）；另有非遗、老字号、农产品三组规则样例；页面明确标注“真实模型回放 / 离线演示”。</div>
    </a>
    <a class="card" href="eval/index.html">
      <div class="t">评测报告（规则层） →</div>
      <div class="d">50 例标注集、逐例命中/漏检、精确率与合规负例误报；只跑本地规则，不是模型效果。</div>
    </a>
    <a class="card" href="eval/candidates.html">
      <div class="t">候选词条模拟 →</div>
      <div class="d">7 条候选规则能补多少漏检、会不会误报合规文案；不调用模型，候选未进词库。</div>
    </a>
    <a class="card" href="capability-boundary.pdf">
      <div class="t">能力边界与评测说明（PDF） →</div>
      <div class="d">两页：它是什么、能做什么、不做什么、证据到哪一步。</div>
    </a>
  </div>

  <div class="stats">
    <div class="stat"><b>50</b>示例标注集</div>
    <div class="stat"><b>26</b>条本地规则 / 11 类</div>
    <div class="stat"><b>445</b>项离线单测</div>
    <div class="stat"><b>10</b>项真实 mongod 集成</div>
    <div class="stat"><b>24</b>条法规测试</div>
  </div>

  <div class="live">
    <b>真实模型 50 例（2026-12-01，temperature=0，单次）</b><br>
    线索召回 82.2% · 精确率 76.4% · 案例检出 95.3% · 合规负例误报 0/7 · 漏检 2 例（C11、O25）
    · <a href="eval/index.html">看逐例报告</a>
  </div>

  <h2>建议评审路线（约 5 分钟）</h2>
  <ol>
    <li>打开「离线评审演示」，提交一段样例，看 C01 真实回放的语义线索、待办、法条与「模型回放」标注；</li>
    <li>打开「评测报告」，看 50 例逐例命中/漏检、规则层基线与真实模型 50 例结果，确认哪些不是模型效果；</li>
    <li>看「能力边界 PDF」，核对“不做什么”与证据到哪一步，再决定是否读仓库里的源码与测试。</li>
  </ol>

  <h2>自检与校验</h2>
  <p>发布前一条命令：<code>npm run preflight</code>（演示 + 静态站 + 法规 + 文档 + 评测集）。拿到发布包后：<code>npm run release:verify -- &lt;发布包目录&gt;</code>，逐项核对哈希、bundle HEAD、zip 入口与自检报告。报告文件随发布包分发。</p>

  <div class="note">
    在线 H5（真实模型）需要 Render + ARK Key，部署步骤见仓库 <code>docs/deploy-h5.md</code>；本页由 <code>tools/build-site.mjs</code> 生成。
    离线演示与规则报告都不联网，不构成法律意见。
  </div>
</div>
</body>
</html>
`
fs.writeFileSync(path.join(site, 'index.html'), html, 'utf8')
console.log(`site: _site (demo/ + eval/ + index.html${fs.existsSync(pdf) ? ' + capability-boundary.pdf' : ''})`)



