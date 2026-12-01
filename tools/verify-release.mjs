#!/usr/bin/env node
// 校验评审发布包：SHA256、RELEASE.json、git bundle、静态站 zip、preflight 报告。
// 用法：node tools/verify-release.mjs [release 目录]
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import JSZip from 'jszip'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dir = path.resolve(root, process.argv[2] || 'release')
const results = []

async function record(name, fn) {
  try {
    const detail = await fn()
    results.push({ name, ok: true, detail })
  } catch (err) {
    results.push({ name, ok: false, detail: err.message })
  }
}

function need(cond, message) {
  if (!cond) throw new Error(message)
}

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
}

const sumsPath = path.join(dir, 'SHA256SUMS.txt')
const releasePath = path.join(dir, 'RELEASE.json')
const bundlePath = path.join(dir, 'yanhe-repo.bundle')

await record('发布目录存在', () => {
  need(fs.existsSync(dir), `找不到目录 ${dir}`)
  return dir
})

await record('SHA256SUMS 完整且匹配', () => {
  need(fs.existsSync(sumsPath), '缺少 SHA256SUMS.txt')
  const lines = fs.readFileSync(sumsPath, 'utf8').split(/\r?\n/).filter((l) => l.trim())
  need(lines.length >= 6, `清单只有 ${lines.length} 行`)
  for (const line of lines) {
    const m = line.match(/^([0-9a-f]{64})\s{2}(.+)$/)
    need(m, `无法解析：${line}`)
    const file = path.join(dir, m[2])
    need(fs.existsSync(file), `清单里的文件不存在：${m[2]}`)
    need(sha256(file) === m[1], `哈希不一致：${m[2]}`)
  }
  return `${lines.length} 个文件`
})

await record('RELEASE.json 与清单一致', () => {
  need(fs.existsSync(releasePath), '缺少 RELEASE.json')
  const meta = readJson(releasePath)
  need(meta.commit && /^[0-9a-f]{40}$/.test(meta.commit), 'commit 不是完整 SHA')
  need(/pass/i.test(meta.demoCheck || ''), `demoCheck 不是通过：${meta.demoCheck}`)
  need(Array.isArray(meta.files) && meta.files.length >= 6, 'files 列表过短')
  for (const f of meta.files) {
    const p = path.join(dir, f.name)
    need(fs.existsSync(p), `RELEASE.json 中的文件不存在：${f.name}`)
    need(fs.statSync(p).size === f.bytes, `大小不一致：${f.name}`)
    need(sha256(p) === f.sha256, `哈希不一致：${f.name}`)
  }
  return `${meta.files.length} 个文件 / ${meta.commit.slice(0, 8)}`
})

await record('git bundle 可验证且 HEAD 一致', () => {
  need(fs.existsSync(bundlePath), '缺少 yanhe-repo.bundle')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'yanhe-bundle-'))
  try {
    spawnSync('git', ['init', '--quiet'], { cwd: tmp })
    const verify = spawnSync('git', ['bundle', 'verify', bundlePath], { cwd: tmp, encoding: 'utf8' })
    need(verify.status === 0, (verify.stderr || verify.stdout || 'git bundle verify 失败').trim())
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
  const heads = spawnSync('git', ['bundle', 'list-heads', bundlePath], { encoding: 'utf8' })
  need(heads.status === 0, 'git bundle list-heads 失败')
  const headLine = heads.stdout.split(/\r?\n/).find((l) => /\sHEAD$/.test(l))
  need(headLine, 'bundle 中没有 HEAD')
  const head = headLine.split(/\s+/)[0]
  const meta = readJson(releasePath)
  need(head === meta.commit, `bundle HEAD ${head.slice(0, 8)} ≠ RELEASE.json ${meta.commit.slice(0, 8)}`)
  return head.slice(0, 12)
})

await record('静态站 zip 四入口齐全', async () => {
  const zip = await JSZip.loadAsync(fs.readFileSync(path.join(dir, '言合-评审材料-静态站.zip')))
  const required = [
    'index.html',
    'demo/index.html',
    'demo/fixtures/c01.json',
    'eval/index.html',
    'capability-boundary.pdf',
    '使用说明.txt'
  ]
  for (const name of required) need(zip.file(name), `zip 缺少 ${name}`)
  const c01 = JSON.parse(await zip.file('demo/fixtures/c01.json').async('string'))
  need(c01.result && c01.result.demoMode === 'replay', 'C01 夹具不是 replay 模式')
  return `6 项入口 / ${Object.keys(zip.files).length} 个条目`
})

await record('preflight 报告完整', () => {
  const md = fs.readFileSync(path.join(dir, '发布前自检报告.md'), 'utf8')
  need(md.includes('发布前自检报告'), '报告标题缺失')
  need(md.includes('全部通过'), '报告结论不是全部通过')
  const json = readJson(path.join(dir, '发布前自检报告.json'))
  need(json.ok === true, '报告 JSON 的 ok 不为 true')
  need(Array.isArray(json.results) && json.results.length >= 6, '检查项少于 6')
  need(json.results.every((r) => r.ok), '存在失败检查项')
  return `${json.results.length} 项 / ${json.commit.slice(0, 8)}`
})

console.log('\n发布包校验：')
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}  —  ${r.detail}`)
const failed = results.filter((r) => !r.ok)
console.log(failed.length ? `\nverify-release: ${failed.length} 项失败` : '\nverify-release: 全部通过')
process.exit(failed.length ? 1 : 0)


