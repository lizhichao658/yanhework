import { describe, it, expect, afterEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { build } = require('../cloudbase/build.cjs')
const scratch = []
function fixture() {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'yanhe-cloud-build-'))
  scratch.push(parent)
  const journal = path.join(parent, 'budget.jsonl')
  fs.writeFileSync(journal, JSON.stringify({ id: 'prior', state: 'reserved', amount: 0.1228772, at: new Date().toISOString() }) + '\n')
  return { parent, journal, output: path.join(parent, 'package') }
}
function files(root, relative = '') {
  return fs.readdirSync(path.join(root, relative), { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(root, path.join(relative, entry.name)) : [path.join(relative, entry.name).replaceAll('\\', '/')])
}
afterEach(() => {
  for (const directory of scratch.splice(0)) {
    const resolved = path.resolve(directory)
    if (!resolved.startsWith(path.resolve(os.tmpdir()) + path.sep) || !path.basename(resolved).startsWith('yanhe-cloud-build-')) throw new Error('unsafe test cleanup')
    fs.rmSync(resolved, { recursive: true, force: true })
  }
})
describe('allowlisted CloudBase source deployment bundle', () => {
  it('packages three complete functions, the native app, disabled AI, and an upward rounded migration baseline', () => {
    const input = fixture()
    const built = build(input)
    expect(built.baseline.accountedCny).toBe(0.122878)
    expect(built.baseline.envId).toBe('cloud1-d2gbs3fy2a2f716a3')
    const list = files(input.output)
    expect(list).toContain('miniprogram/pages/check/index.wxml')
    expect(list).toContain('miniprogram/utils/cloud-client.js')
    expect(list.some(name => /\.env|runtime\/budget|private\.config|node_modules|\.mp4|\.wav/.test(name))).toBe(false)
    for (const name of built.functions) {
      expect(list).toContain(`cloudfunctions/${name}/index.js`)
      expect(list).toContain(`cloudfunctions/${name}/core/prompts/audit-v1.md`)
      expect(list).toContain(`cloudfunctions/${name}/core/prompts/audit-v2.md`)
      const pack = JSON.parse(fs.readFileSync(path.join(input.output, 'cloudfunctions', name, 'package.json')))
      expect(pack.dependencies['wx-server-sdk']).toBe('4.0.2')
    }
    const config = JSON.parse(fs.readFileSync(path.join(input.output, 'cloudbaserc.json')))
    expect(config.functions.every(fn => fn.envVariables.YANHE_AI_ENABLED === '0' && !fn.triggers)).toBe(true)
    expect(config.functions.every(fn => fn.envVariables.YANHE_APP_ID === 'wx69e2020322eeb528')).toBe(true)
    expect(config.functions.map(fn => [fn.name, fn.runtime, fn.timeout, fn.memorySize])).toEqual([
      ['yanheGateway', 'Nodejs20.19', 20, 256],
      ['yanheWorker', 'Nodejs20.19', 60, 512],
      ['yanheAdmin', 'Nodejs20.19', 15, 256]
    ])
    expect(JSON.parse(fs.readFileSync(path.join(input.output, 'function-security.json'))).yanheAdmin.invoke).toBe(false)
    expect(JSON.parse(fs.readFileSync(path.join(input.output, 'function-security.json'))).yanheWorker.invoke).toBe(false)
    expect(JSON.parse(fs.readFileSync(path.join(input.output, 'project.config.json')))).toMatchObject({ appid: 'wx69e2020322eeb528', miniprogramRoot: 'miniprogram/', cloudfunctionRoot: 'cloudfunctions/' })
  })
  it('never silently resets historical costs or overwrites a prior deployment', () => {
    const input = fixture()
    expect(() => build({ ...input, journal: path.join(input.parent, 'missing') })).toThrow('零余额')
    build(input)
    expect(() => build(input)).toThrow('覆盖')
    const corrupted = fixture(); fs.writeFileSync(corrupted.journal, 'not json')
    expect(() => build(corrupted)).toThrow()
  })
})
