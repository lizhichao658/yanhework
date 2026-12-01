import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const require = createRequire(import.meta.url)
const { prepareProbePath } = require('../server/cloud-runtime.cjs')
const ownedFiles = []
const ownedDirectories = []

function sourceFixture() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'yanhe-probe-source-'))
  ownedDirectories.push(directory)
  const file = path.join(directory, 'fixture')
  fs.writeFileSync(file, Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0, 0xff, 0x42]))
  ownedFiles.push(file)
  return file
}

function ownPrepared(file) {
  ownedFiles.push(file)
  ownedDirectories.push(path.dirname(file))
  return file
}

afterEach(() => {
  vi.restoreAllMocks()
  for (const file of ownedFiles.splice(0)) {
    if (fs.existsSync(file)) {
      // Windows maps chmod(0500) to read-only; restore write permission before
      // deleting just this test-owned file.
      fs.chmodSync(file, 0o600)
      fs.unlinkSync(file)
    }
  }
  for (const directory of ownedDirectories.splice(0).reverse()) {
    if (fs.existsSync(directory)) fs.rmdirSync(directory)
  }
})

describe('private Linux ffprobe preparation', () => {
  it('copies all bytes into an independent temporary directory without changing the source', () => {
    const source = sourceFixture()
    const before = fs.statSync(source)
    const expected = fs.readFileSync(source)
    const prepared = ownPrepared(prepareProbePath(source, 'linux'))

    expect(prepared).not.toBe(source)
    expect(path.basename(prepared)).toBe('ffprobe')
    expect(path.dirname(path.dirname(prepared))).toBe(path.resolve(os.tmpdir()))
    expect(path.basename(path.dirname(prepared))).toMatch(/^yanhe-probe-/)
    expect(fs.readFileSync(prepared)).toEqual(expected)
    expect(fs.readFileSync(source)).toEqual(expected)
    expect(fs.statSync(source).mode).toBe(before.mode)
    expect(fs.statSync(source).mtimeMs).toBe(before.mtimeMs)
    if (process.platform === 'linux') {
      expect(fs.statSync(path.dirname(prepared)).mode & 0o777).toBe(0o700)
      expect(fs.statSync(prepared).mode & 0o777).toBe(0o500)
    }
  })

  it('gives separate preparations separate files instead of overwriting an existing copy', () => {
    const source = sourceFixture()
    const first = ownPrepared(prepareProbePath(source, 'linux'))
    const second = ownPrepared(prepareProbePath(source, 'linux'))
    expect(path.dirname(first)).not.toBe(path.dirname(second))
    expect(fs.readFileSync(first)).toEqual(fs.readFileSync(second))
  })

  it.each(['win32', 'darwin'])('keeps the package path on %s', platform => {
    const source = sourceFixture()
    expect(prepareProbePath(source, platform)).toBe(source)
  })

  it('removes its own partial copy and directory if making the copy executable fails', () => {
    const source = sourceFixture()
    const originalChmod = fs.chmodSync
    let attemptedTarget
    vi.spyOn(fs, 'chmodSync').mockImplementation((file, mode) => {
      if (path.basename(file) === 'ffprobe') {
        attemptedTarget = file
        throw Object.assign(new Error('fixture permission failure'), { code: 'EPERM' })
      }
      return originalChmod(file, mode)
    })

    expect(() => prepareProbePath(source, 'linux')).toThrow('fixture permission failure')
    expect(attemptedTarget).toBeTruthy()
    expect(fs.existsSync(attemptedTarget)).toBe(false)
    expect(fs.existsSync(path.dirname(attemptedTarget))).toBe(false)
    expect(fs.existsSync(source)).toBe(true)
  })
})
