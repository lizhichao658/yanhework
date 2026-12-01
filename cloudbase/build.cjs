'use strict'
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { BudgetLedger } = require('../server/budget.cjs')
const { ENV_ID, APP_ID } = require('../server/cloud-config.cjs')
const CORE = [
  'server/config.cjs', 'server/budget.cjs', 'server/ark.cjs', 'server/media.cjs',
  'server/chat.cjs', 'miniprogram/utils/chat-state.js', 'prompts/chat-v1.md',
  'server/cloud-config.cjs', 'server/cloud-database.cjs', 'server/cloud-store.cjs', 'server/cloud-handlers.cjs', 'server/cloud-runtime.cjs', 'server/cloud-storage.cjs',
  'miniprogram/utils/engine-instance.js', 'miniprogram/utils/rule-engine.js', 'miniprogram/utils/dictionary.js',
  'prompts/audit-v1.md', 'prompts/audit-v2.md'
]
function build({ root = path.resolve(__dirname, '..'), output, journal = path.join(root, 'server/runtime/budget.jsonl') }) {
  if (!output || !path.isAbsolute(output)) throw new Error('请提供新的绝对输出目录')
  const target = path.resolve(output)
  if (fs.existsSync(target)) throw new Error('输出目录已存在；不会覆盖现有部署或重置预算')
  if (!fs.existsSync(journal)) throw new Error('未找到历史预算账本，不能生成零余额迁移基线')
  const bytes = fs.readFileSync(journal)
  const used = new BudgetLedger(journal, 30).used()
  const amount = Math.ceil(used * 1000000) / 1000000
  if (amount > 30) throw new Error('历史占用已达到预算上限，请先核对账单')
  const baseline = { envId: ENV_ID, limitCny: 30, accountedCny: amount, generatedAt: new Date().toISOString(), sourceJournalHash: crypto.createHash('sha256').update(bytes).digest('hex') }
  baseline.baselineId = crypto.createHash('sha256').update(JSON.stringify(baseline)).digest('hex')
  fs.mkdirSync(target, { recursive: false })
  const put = (relative, text) => { const file = path.join(target, relative); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text) }
  const json = (relative, value) => put(relative, JSON.stringify(value, null, 2) + '\n')
  const copy = (from, to) => { const source = path.join(root, from); if (fs.lstatSync(source).isSymbolicLink()) throw new Error('部署源文件存在符号链接，未自动打包'); const dest = path.join(target, to); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(source, dest) }
  const roles = [['yanheGateway', 'gateway', 20, 256], ['yanheWorker', 'worker', 60, 512], ['yanheAdmin', 'admin', 15, 256]]
  for (const [name, role] of roles) {
    for (const relative of CORE) copy(relative, `cloudfunctions/${name}/core/${relative}`)
    put(`cloudfunctions/${name}/index.js`, `const sdk = require('wx-server-sdk')\nconst { createRuntime } = require('./core/server/cloud-runtime.cjs')\nlet runtime\nexports.main = (event, context) => {\n  if (!runtime) runtime = createRuntime(sdk, '${role}')\n  return runtime.${role}(event, context)\n}\n`)
    json(`cloudfunctions/${name}/package.json`, { name: name.toLowerCase(), version: '0.3.0', private: true, main: 'index.js', dependencies: Object.assign({ 'wx-server-sdk': '4.0.2' }, role === 'worker' ? { '@ffprobe-installer/ffprobe': '2.1.2' } : {}) })
    if (role === 'admin') json(`cloudfunctions/${name}/core/deployment/migration-baseline.json`, baseline)
  }
  // A timer has recurring resource costs. Supply a template; do not activate it
  // merely by uploading code. The operator enables it after quota review.
  json('cloudfunctions/yanheWorker/config.timer.example.json', { triggers: [{ name: 'yanheQueuedJobs', type: 'timer', config: '0 * * * * * *' }] })
  json('cloudbaserc.json', { version: '2.0', envId: ENV_ID, functionRoot: 'cloudfunctions', functions: roles.map(([name, , timeout, memorySize]) => ({ name, type: 'Event', handler: 'index.main', runtime: 'Nodejs20.19', timeout, memorySize, installDependency: true, envVariables: { CLOUDBASE_ENV_ID: ENV_ID, YANHE_APP_ID: APP_ID, YANHE_AI_ENABLED: '0' } })) })
  json('function-security.json', { '*': { invoke: "auth.loginType != 'ANONYMOUS' && auth != null" }, yanheGateway: { invoke: "auth.loginType != 'ANONYMOUS' && auth != null" }, yanheWorker: { invoke: false }, yanheAdmin: { invoke: false } })
  json('database-security.json', { read: false, write: false })
  const original = JSON.parse(fs.readFileSync(path.join(root, 'miniprogram/project.config.json'), 'utf8'))
  json('project.config.json', Object.assign({}, original, { appid: APP_ID, projectname: 'yanhe-cloud', miniprogramRoot: 'miniprogram/', cloudfunctionRoot: 'cloudfunctions/' }))
  function copyMini(relative) {
    for (const entry of fs.readdirSync(path.join(root, relative), { withFileTypes: true })) {
      if (entry.isSymbolicLink()) throw new Error('小程序目录存在符号链接，未自动打包')
      if (entry.name === 'cloudfunctions' || entry.name === 'node_modules' || /^project(?:\.private)?\.config\.json$/.test(entry.name) || entry.name.startsWith('.')) continue
      const child = relative + '/' + entry.name
      if (entry.isDirectory()) copyMini(child)
      else if (/\.(?:js|json|wxml|wxss|png|jpg|jpeg|webp|svg|ico)$/.test(entry.name)) copy(child, child)
    }
  }
  copyMini('miniprogram')
  copy('cloudbase/README.md', 'README.md')
  put('ENVIRONMENT.txt', `环境：${ENV_ID}\n小程序：${APP_ID}\n初始历史占用（保守向上取整）：${amount} 元\n迁移基线 ID：${baseline.baselineId}\n构建时间：${baseline.generatedAt}\n\n无密钥；未自动初始化预算、上传函数、创建触发器或启用模型。\n`)
  return { output: target, baseline, functions: roles.map(([name]) => name) }
}
if (require.main === module) {
  try { console.log(JSON.stringify(build({ output: process.argv[2] }))) }
  catch (cause) { console.error(cause.message); process.exitCode = 1 }
}
module.exports = { build, CORE }
