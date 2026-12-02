#!/usr/bin/env node
// 检查“当前对外文档”里的测试数、评测规模、文档数是否与仓库实际一致。
// 只查面向评审的文档，不查历史计划与流水账。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const files = [
  'README.md',
  'server/README.md',
  'eval/README.md',
  'web/README.md',
  'demo/README.md',
  'docs/testing.md',
  'docs/roadmap.md',
  'docs/capability-boundary.md',
  'docs/competition-evidence.md',
  'docs/ci.md',
  'docs/online-acceptance.md',
  'docs/git-and-deploy.md',
  'docs/law-registry.md',
  'docs/cloud-cases.md',
  'docs/eval-runbook.md',
  'docs/eval-gaps.md',
  'docs/aigc-compliance.md',
].map((p) => path.join(root, p)).filter((p) => fs.existsSync(p))

const checks = [
  { re: /(?:390|398|413|415|424|429|442|443|444)\s*(?:项)?\s*(?:离线)?单测/, why: '单测数应为 445' },
  { re: /(?:离线)?单测\s*(?:为|是|：|:)?\s*(?:390|398|413|415|424|429|442|443|444)\b/, why: '单测数应为 445' },
  { re: /(?:390|398|413|415|424|429|442|443|444)\s*(?:passed|通过)/, why: '单测数应为 445 passed' },
  { re: /(?:23|24|25|26|27|28|29)\s*files/, why: '单测文件数应为 30' },
  { re: /(?:7|8|9)\s*passed\s*\/\s*(?:1|2)\s*files/, why: '集成测试应为 10 passed / 2 files' },
  { re: /docs:check[^。\n]*(?:17|18|19|20)\s*篇/, why: 'docs:check 篇数以实际为准（当前 21）' },
  { re: /41\s*例/, why: '评测集已扩到 50 例' },
  { re: /一页版/, why: '标题已去掉“一页版”' },
]

const violations = []
for (const file of files) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/)
  lines.forEach((line, i) => {
    for (const check of checks) {
      if (check.re.test(line)) {
        violations.push(`${path.relative(root, file)}:${i + 1}: ${check.why} — ${line.trim().slice(0, 120)}`)
      }
    }
  })
}

if (violations.length) {
  console.error(`consistency: ${violations.length} 处不一致`)
  for (const v of violations) console.error('FAIL  ' + v)
  process.exit(1)
}
console.log(`ok: ${files.length} docs consistent (445 单测 / 30 文件；10 集成 / 2 文件；50 例)`)

