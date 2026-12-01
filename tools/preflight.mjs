// 发布前一条命令：离线演示四组冒烟 + 静态站三入口 + 文档/法规/评测校验。
// 用法：npm run preflight            （需要本机 Chrome/Edge）
//       npm run preflight -- --skip-browser   （无浏览器环境；仍检查静态站与文档）
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const args = process.argv.slice(2)
const skipBrowser = args.includes('--skip-browser')

const results = []
function run(label, command, commandArgs) {
  process.stdout.write(`\n== ${label} ==\n`)
  const res = spawnSync(command, commandArgs, { cwd: root, stdio: 'inherit' })
  const ok = res.status === 0
  results.push({ label, ok, code: res.status })
  return ok
}

function runNode(label, script, scriptArgs = []) {
  return run(label, process.execPath, [path.join(root, script), ...scriptArgs])
}

// 1. 离线演示四组样例（无浏览器时跳过，不算失败）
if (skipBrowser) {
  console.log('\n== 离线演示四组样例 ==\nSKIP（--skip-browser）')
} else {
  process.stdout.write('\n== 离线演示四组样例 ==\n')
  const res = spawnSync(process.execPath, [path.join(root, 'tools/check-demo.mjs')], { cwd: root, stdio: 'inherit' })
  if (res.status === 0) results.push({ label: 'demo:check', ok: true, code: 0 })
  else if (res.status === 2) { console.log('SKIP（未找到浏览器）'); results.push({ label: 'demo:check', ok: true, code: 2, skipped: true }) }
  else results.push({ label: 'demo:check', ok: false, code: res.status })
}

// 2. 静态站三入口
if (!fs.existsSync(path.join(root, '_site', 'index.html'))) {
  runNode('构建评审站', 'tools/build-site.mjs')
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.pdf': 'application/pdf'
}
const siteRoot = path.join(root, '_site')
const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  let file = path.join(siteRoot, urlPath)
  if (urlPath.endsWith('/')) file = path.join(file, 'index.html')
  if (!file.startsWith(siteRoot) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); return res.end('not found')
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' })
  fs.createReadStream(file).pipe(res)
})

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const port = server.address().port
await new Promise((resolve) => {
  const child = spawn(process.execPath, [path.join(root, 'tools/check-deploy.mjs'), `http://127.0.0.1:${port}/`, '--static'], { cwd: root, stdio: 'inherit' })
  child.on('close', (code) => {
    results.push({ label: '静态站三入口', ok: code === 0, code })
    resolve()
  })
})
server.close()

// 3. 文档、法规、评测
runNode('法规引用', 'tools/check-laws.cjs')
runNode('文档链接与命令', 'tools/check-docs.mjs')
runNode('文档数字一致性', 'tools/check-consistency.mjs')
runNode('评测集校验', 'eval/run-eval.mjs', ['--validate'])

const failed = results.filter((r) => !r.ok)
console.log('\n== 汇总 ==')
for (const r of results) console.log(`${r.ok ? (r.skipped ? 'SKIP' : 'PASS') : 'FAIL'}  ${r.label}`)
console.log(failed.length ? `\npreflight: ${failed.length} 项失败` : '\npreflight: 全部通过')
process.exit(failed.length ? 1 : 0)
