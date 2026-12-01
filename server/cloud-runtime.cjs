'use strict'
const path = require('node:path')
const fs = require('node:fs')
const os = require('node:os')
const { execFile } = require('node:child_process')
const { readCloudConfig, WORKER_SDK_TIMEOUT_MS } = require('./cloud-config.cjs')
const { createDatabaseAdapter } = require('./cloud-database.cjs')
const { createCloudStore } = require('./cloud-store.cjs')
const { createCaseRepo } = require('./cloud-cases.cjs')
const { createHandlers } = require('./cloud-handlers.cjs')
const { downloadCloudFile } = require('./cloud-storage.cjs')

function prepareProbePath(sourcePath, platform = process.platform) {
  if (platform !== 'linux') return sourcePath
  // The installed package can be read-only and its published binary lacks an
  // execute bit. Prepare a private executable copy once per cached runtime.
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'yanhe-probe-'))
  const target = path.join(directory, 'ffprobe')
  try {
    fs.chmodSync(directory, 0o700)
    fs.copyFileSync(sourcePath, target, fs.constants.COPYFILE_EXCL)
    fs.chmodSync(target, 0o500)
    return target
  } catch (error) {
    try { fs.unlinkSync(target) } catch (_) { /* Only our newly created file. */ }
    try { fs.rmdirSync(directory) } catch (_) { /* No recursive removal. */ }
    throw error
  }
}

function createRuntime(sdk, role, env = process.env) {
  const config = readCloudConfig(env)
  sdk.init(Object.assign({ env: config.envId }, role === 'worker' ? { timeout: WORKER_SDK_TIMEOUT_MS } : {}))
  const database = createDatabaseAdapter(sdk.database({ throwOnNotFound: false }))
  const store = createCloudStore({ db: database, envId: config.envId, budgetLimit: config.ark.budget })
  const caseRepo = createCaseRepo({ db: database })
  let probePath
  if (role === 'worker') probePath = prepareProbePath(require('@ffprobe-installer/ffprobe').path)
  let binaryError = null
  let baseline = null
  if (role === 'admin') baseline = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'deployment', 'migration-baseline.json'), 'utf8'))
  return createHandlers({
    config, store, caseRepo, baseline, probePath,
    getBinaryError: () => binaryError,
    getIdentity: () => sdk.getWXContext(),
    downloadFile: (fileID, size, options) => downloadCloudFile(sdk, fileID, size, globalThis.fetch, options),
    async deleteFile(fileID) {
      const value = await sdk.deleteFile({ fileList: [fileID] })
      if (value.fileList && value.fileList.some(item => item.status !== 0)) throw new Error('云文件清理未完成')
    },
    async probeWorker() {
      const response = await sdk.callFunction({ name: 'yanheWorker', data: { action: 'health' } })
      return response.result
    },
    probeBinary: () => new Promise(resolve => {
      if (!probePath) { binaryError = { code: 'BINARY_PATH_MISSING' }; resolve(false); return }
      execFile(probePath, ['-version'], { timeout: 3000, maxBuffer: 32768, windowsHide: true }, error => {
        binaryError = error ? { code: error.code || 'PROBE_FAILED', errno: error.errno || null, signal: error.signal || null, killed: !!error.killed } : null
        resolve(!error)
      })
    })
  })
}
module.exports = { createRuntime, prepareProbePath }
