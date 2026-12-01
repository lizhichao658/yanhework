#!/usr/bin/env node
// 把 _site 打包成可离线打开的 zip（评审没网/没账号时直接解压）。
// 用法：node tools/zip-site.mjs [--out docs/言合-评审材料-静态站.zip]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import JSZip from 'jszip'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const outArg = args.indexOf('--out')
const outPath = path.resolve(root, outArg >= 0 ? args[outArg + 1] : 'docs/言合-评审材料-静态站.zip')
const site = path.join(root, '_site')

if (!fs.existsSync(path.join(site, 'index.html'))) {
  console.error('缺少 _site/index.html：先运行 node tools/build-site.mjs')
  process.exit(1)
}

const zip = new JSZip()

function walk(dir, rel = '') {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name)
    const next = rel ? `${rel}/${entry.name}` : entry.name
    if (entry.isDirectory()) walk(abs, next)
    else if (entry.isFile()) zip.file(next, fs.readFileSync(abs))
  }
}
walk(site)

zip.file(
  '使用说明.txt',
  [
    '言合 · 评审材料（离线包）',
    '',
    '1. 双击 index.html 打开落地页；',
    '2. 「离线评审演示」不需要联网、不需要 Key；',
    '3. 「评测报告」是规则层基线，不是模型效果；',
    '4. 「能力边界与评测说明.pdf」为两页说明。',
    '',
    '在线真实模型入口需要 Render + ARK Key，见仓库 docs/deploy-h5.md。',
    '本包不联网、不收集任何数据，不构成法律意见。',
  ].join('\r\n')
)

const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } })
fs.mkdirSync(path.dirname(outPath), { recursive: true })
fs.writeFileSync(outPath, buffer)
console.log(`zip: ${path.relative(root, outPath)} (${(buffer.length / 1024).toFixed(1)} KB)`)
