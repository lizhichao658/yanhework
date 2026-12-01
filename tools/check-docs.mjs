// 文档自检：本地链接/图片是否存在、npm 脚本是否存在、node 入口是否存在、是否残留本机绝对路径。
// 用法：node tools/check-docs.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const scripts = pkg.scripts || {}

const files = []
for (const dir of ['docs', 'eval', 'web', 'server']) {
  const full = path.join(root, dir)
  if (!fs.existsSync(full)) continue
  for (const name of fs.readdirSync(full)) {
    if (name.endsWith('.md') && !/^report-/.test(name)) files.push(path.join(full, name))
  }
}
for (const name of ['README.md', 'AGENTS.md']) {
  const full = path.join(root, name)
  if (fs.existsSync(full)) files.push(full)
}

const errors = []
const warnings = []
const linkRe = /\[[^\]]*\]\(([^)]+)\)/g
const npmRe = /npm(?:\.cmd)? run ([A-Za-z0-9:_-]+)/g
const nodeRe = /node ([^\s`"']+)/g

for (const file of files) {
  const text = fs.readFileSync(file, 'utf8')
  const rel = path.relative(root, file)

  if (/C:\\Users\\/i.test(text)) errors.push(rel + ': 残留本机绝对路径 C:\\Users\\...')

  let m
  while ((m = linkRe.exec(text))) {
    let target = m[1].trim().replace(/^<|>$/g, '')
    if (!target || /^(https?:|mailto:|#)/i.test(target) || target.includes('<')) continue
    target = target.split('#')[0]
    if (!target) continue
    const resolved = path.resolve(path.dirname(file), target)
    if (!fs.existsSync(resolved)) errors.push(rel + ': 链接不存在 ' + target)
  }

  while ((m = npmRe.exec(text))) {
    if (!scripts[m[1]]) errors.push(rel + ': npm 脚本不存在 ' + m[1])
  }

  while ((m = nodeRe.exec(text))) {
    const target = m[1].replace(/^["']|["']$/g, '')
    if (target.startsWith('<') || target.startsWith('-')) continue
    if (!fs.existsSync(path.resolve(root, target))) errors.push(rel + ': node 入口不存在 ' + target)
  }

  if (/\(一页版\)/.test(text)) warnings.push(rel + ': 标题仍写“一页版”')
}

if (warnings.length) {
  console.log('WARN:')
  for (const w of warnings) console.log('  ' + w)
}
if (errors.length) {
  console.log('FAIL:')
  for (const e of errors) console.log('  ' + e)
  process.exit(1)
}
console.log('ok: ' + files.length + ' docs checked')
