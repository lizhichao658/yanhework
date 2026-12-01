#!/usr/bin/env node
// 生成可移交的发布目录：源码 bundle + 离线评审站 zip + 能力边界 PDF + 校验清单。
// 用法：node tools/build-release.mjs [--out <目录>] [--allow-dirty]
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const args = process.argv.slice(2)

function argValue(name, fallback) {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : fallback
}
const allowDirty = args.includes('--allow-dirty')
const outDir = path.resolve(root, argValue('--out', 'release'))

function git(...gitArgs) {
  return execFileSync('git', gitArgs, { cwd: root, encoding: 'utf8' }).trim()
}

function runNode(script, ...extra) {
  console.log(`\n> node ${script} ${extra.join(' ')}`.trim())
  execFileSync(process.execPath, [script, ...extra], { cwd: root, stdio: 'inherit' })
}

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
}

function copy(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true })
  fs.copyFileSync(src, dst)
}

// 1. 仓库状态
const dirty = git('status', '--porcelain')
if (dirty && !allowDirty) {
  console.error('工作区有未提交改动，先提交或加 --allow-dirty：\n' + dirty)
  process.exit(1)
}
const commit = git('rev-parse', 'HEAD')
const short = commit.slice(0, 7)
const branch = git('rev-parse', '--abbrev-ref', 'HEAD')
const builtAt = new Date().toISOString()
console.log(`repo: ${branch} @ ${short}${dirty ? '（dirty）' : ''}`)
console.log(`out : ${outDir}`)

// 2. 重建评审站与离线 zip
runNode('tools/build-site.mjs')
runNode('tools/zip-site.mjs')

// 2.1 离线演示四组样例冒烟（需要本机 Chrome/Edge；可用 --skip-demo 跳过）
let demoCheck = 'skipped'
if (!args.includes('--skip-demo')) {
  console.log('demo check: 四组样例（sample=0..3）')
  execFileSync(process.execPath, [path.join(root, 'tools', 'check-demo.mjs')], { cwd: root, stdio: 'inherit' })
  demoCheck = '4/4 pass'
}

// 3. 组装发布目录
fs.mkdirSync(outDir, { recursive: true })
const files = {
  bundle: path.join(outDir, 'yanhe-repo.bundle'),
  site: path.join(outDir, '言合-评审材料-静态站.zip'),
  pdf: path.join(outDir, '言合-能力边界与评测说明.pdf'),
  deck: path.join(outDir, '言合-答辩-8页.pdf'),
  report: path.join(outDir, '发布前自检报告.md'),
  reportJson: path.join(outDir, '发布前自检报告.json'),
  copyText: path.join(outDir, '作品简介-报名表可粘贴.md'),
  readme: path.join(outDir, 'README-移交说明.md'),
  sums: path.join(outDir, 'SHA256SUMS.txt'),
  meta: path.join(outDir, 'RELEASE.json'),
}
execFileSync('git', ['bundle', 'create', files.bundle, '--all'], { cwd: root, stdio: 'inherit' })
copy(path.join(root, 'docs', '言合-评审材料-静态站.zip'), files.site)
copy(path.join(root, 'docs', 'capability-boundary.pdf'), files.pdf)
copy(path.join(root, 'deck', '言合-答辩-8页.pdf'), files.deck)
copy(path.join(root, 'docs', 'preflight-report.md'), files.report)
copy(path.join(root, 'docs', 'preflight-report.json'), files.reportJson)
copy(path.join(root, 'docs', 'submission-copy.md'), files.copyText)

const readme = [
  `# 言合 · 评审发布包（${short}）`,
  '',
  `- 仓库：${branch} @ \`${commit}\``,
  `- 生成：${builtAt}`,
  `- 版本：${pkg.version || '—'}`,
  '',
  '## 目录里有什么',
  '',
  '| 文件 | 用途 |',
  '| --- | --- |',
  '| `言合-评审材料-静态站.zip` | 解压后双击 `index.html`：离线演示（含 C01 真实模型回放）、规则评测报告、能力边界 PDF，不联网 |',
  '| `yanhe-repo.bundle` | 完整 Git 历史；`git clone yanhe-repo.bundle yanhe` 即可拿到源码 |',
  '| `言合-能力边界与评测说明.pdf` | 两页说明：能做什么、不做什么、证据到哪一步 |',
  '| `言合-答辩-8页.pdf` | 8 页评审 deck：问题、方案、架构、数据、模型、证据、边界 |',
  '| `发布前自检报告.md` | 发布前一条命令的逐项结果、环境与复现命令 |',
  '| `发布前自检报告.json` | 同一份报告的机器可读版本 |',
  '| `作品简介-报名表可粘贴.md` | 一句话、300/500 字简介、五项能力要点与边界，可直接填报名表 |',
  '| `SHA256SUMS.txt` | 全部文件的 SHA256 |',
  '| `RELEASE.json` | 机器可读的提交、时间、文件清单 |',
  '',
  '仓库内另有 `docs/competition-matrix.md`：三项竞赛要求逐条对照、判定与缺口。',
  '',
  '## 怎么验收',  '',
  '```bash',
  'git bundle verify yanhe-repo.bundle',
  'git clone yanhe-repo.bundle yanhe && cd yanhe',
  'npm ci --ignore-scripts',
  'npm test                          # 444 passed / 30 files',
  'npm run law:check                 # 法条引用全部可解析',
  'npm run docs:check                # 链接/脚本/本机路径',
  'npm run docs:consistency          # 文档数字与测试规模一致',
  'npm run demo:check                # 离线演示四组样例 4/4（需浏览器；CI 跳过）',
  'npm run preflight                 # 发布前一条命令：演示+静态站+法规+文档+评测（无浏览器加 -- --skip-browser）',
  'npm run release:verify -- <发布包目录>  # 校验哈希、bundle HEAD、zip 入口与自检报告',
  'node eval/run-eval.mjs --validate # 50 例标注集校验',
  '```',
  '',
  'MongoDB 集成测试需本机 mongod（或首次自动下载）：',
  '',
  '```bash',
  'MONGOMS_SYSTEM_BINARY=C:\\path\\to\\mongod.exe npm run test:integration   # 10 passed / 2 files',
  '```',
  '',
  '## 边界',
  '',
  '- 离线演示与规则报告不调用模型；50 例真实模型评测需普通按量 ARK Key（预计约 0.15 元）。',
  '- 在线真实模型 H5 需 Render + ARK Key，步骤见仓库 `docs/deploy-h5.md`。',
  '- 官方案例为监管公开案例的案情改编，不是处罚决定书原文；不构成法律意见。',
  '',
].join('\r\n')
fs.writeFileSync(files.readme, readme, 'utf8')

const entries = [files.bundle, files.site, files.pdf, files.deck, files.report, files.reportJson, files.copyText, files.readme].map((f) => ({
  name: path.basename(f),
  bytes: fs.statSync(f).size,
  sha256: sha256(f),
}))
const sums = entries.map((e) => `${e.sha256}  ${e.name}`).join('\r\n') + '\r\n'
fs.writeFileSync(files.sums, sums, 'utf8')

const meta = {
  name: '言合 · 评审发布包',
  version: pkg.version || null,
  commit,
  branch,
  dirty: Boolean(dirty),
  builtAt,
  demoCheck,
  files: entries.map((e) => ({ name: e.name, bytes: e.bytes, sha256: e.sha256 })),
  checks: ['npm test', 'npm run law:check', 'npm run docs:check', 'npm run docs:consistency', 'node eval/run-eval.mjs --validate', 'npm run test:integration', 'npm run demo:check'],
}
fs.writeFileSync(files.meta, JSON.stringify(meta, null, 2) + '\n', 'utf8')

// 4. 自检
execFileSync('git', ['bundle', 'verify', files.bundle], { cwd: root, stdio: 'inherit' })
for (const e of entries) {
  const actual = sha256(path.join(outDir, e.name))
  if (actual !== e.sha256) throw new Error(`${e.name} 校验失败`)
}
// 发布包级自检：哈希、RELEASE.json、bundle HEAD、zip 入口、preflight 报告
execFileSync(process.execPath, [path.join(root, 'tools', 'verify-release.mjs'), outDir], { cwd: root, stdio: 'inherit' })
console.log(`\nrelease: ${outDir}`)
for (const e of entries) console.log(`  ${e.name}  ${(e.bytes / 1024).toFixed(1)} KB  ${e.sha256.slice(0, 12)}…`)
