import { describe, it, expect } from 'vitest'
import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'
import { access, readFile, stat } from 'node:fs/promises'
import path from 'node:path'

const require = createRequire(import.meta.url)
const { validateMedia } = require('../server/media.cjs')
const hasFfprobe = spawnSync('ffprobe', ['-version'], { windowsHide: true, timeout: 3000 }).status === 0

// A real PCM WAV fixture: unsigned 8-bit mono silence, 8 kHz.
function wav(seconds = 1) {
  const sampleCount = Math.round(seconds * 8000)
  const bytes = Buffer.alloc(44 + sampleCount, 128)
  bytes.write('RIFF', 0)
  bytes.writeUInt32LE(36 + sampleCount, 4)
  bytes.write('WAVEfmt ', 8)
  bytes.writeUInt32LE(16, 16)
  bytes.writeUInt16LE(1, 20)
  bytes.writeUInt16LE(1, 22)
  bytes.writeUInt32LE(8000, 24)
  bytes.writeUInt32LE(8000, 28)
  bytes.writeUInt16LE(1, 32)
  bytes.writeUInt16LE(8, 34)
  bytes.write('data', 36)
  bytes.writeUInt32LE(sampleCount, 40)
  return { type: 'audio', name: 'sample.wav', mimeType: 'audio/wav', data: bytes.toString('base64') }
}

const wavMetadata = {
  streams: [{ codec_type: 'audio', codec_name: 'pcm_u8', duration: '1.0' }],
  frames: [{ media_type: 'audio' }],
  format: { duration: '1.0', format_name: 'wav' }
}

describe('media validation rejects untrusted uploads', () => {
  it('uses the cloud probe deadline while retaining the local default', async () => {
    const limits = []
    const probe = async (filePath, options) => { limits.push(options.timeout); return wavMetadata }
    await validateMedia(wav(), { probe, timeoutMs: 5000 })
    await validateMedia(wav(), { probe })
    expect(limits).toEqual([5000, 10000])
  })
  it.each(['data:audio/wav;base64,AAAA', 'https://example.com/a.wav', '!!!!', 'A===', 'AAAA\n', 'AB==', ''])('rejects malformed or noncanonical Base64: %s', async data => {
    await expect(validateMedia({ ...wav(), data })).rejects.toMatchObject({ code: 'INVALID_MEDIA' })
  })

  it('rejects unknown media kinds and does not treat URLs as local inputs', async () => {
    await expect(validateMedia({ type: 'document', data: 'AAAA' })).rejects.toMatchObject({ code: 'UNSUPPORTED_MEDIA' })
    await expect(validateMedia({ ...wav(), data: 'https://example.com/a.mp3' })).rejects.toMatchObject({ code: 'INVALID_MEDIA' })
  })

  it('does not accept a WAV renamed as an image', async () => {
    await expect(validateMedia({ ...wav(), type: 'image', name: 'poster.jpg', mimeType: 'image/jpeg' })).rejects.toMatchObject({ code: 'UNSUPPORTED_MEDIA' })
  })

  it('enforces the decoded size even if the client claims a small file', async () => {
    const bytes = Buffer.alloc(8 * 1024 * 1024 + 1)
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(bytes)
    await expect(validateMedia({ type: 'image', name: 'tiny.png', data: bytes.toString('base64'), size: 1 })).rejects.toMatchObject({ code: 'MEDIA_TOO_LARGE' })
  })

  it('turns a missing ffprobe into a manual-verification error', async () => {
    await expect(validateMedia(wav(), { probePath: 'yanhe-nonexistent-ffprobe-test' })).rejects.toMatchObject({ code: 'MEDIA_INSPECTION_UNAVAILABLE' })
  })

  it('requires decodable audio frames and a real audio stream', async () => {
    await expect(validateMedia(wav(), { probe: async () => ({ ...wavMetadata, streams: [] }) })).rejects.toMatchObject({ code: 'INVALID_MEDIA' })
    await expect(validateMedia(wav(), { probe: async () => ({ ...wavMetadata, frames: [] }) })).rejects.toMatchObject({ code: 'INVALID_MEDIA' })
  })

  it('refuses unknown actual duration even when client duration is supplied', async () => {
    await expect(validateMedia({ ...wav(), duration: 5 }, { probe: async () => ({
      ...wavMetadata, streams: [{ codec_type: 'audio', codec_name: 'pcm_u8' }], format: { format_name: 'wav' }
    }) })).rejects.toMatchObject({ code: 'INVALID_MEDIA' })
  })

  it('does not trust a misleading file suffix or declared MIME', async () => {
    const result = await validateMedia({ ...wav(), name: '../../sample.mp3', mimeType: 'audio/mpeg', duration: 999, size: 999 }, { probe: async () => wavMetadata })
    expect(result).toMatchObject({ name: 'sample.mp3', mimeType: 'audio/wav', duration: 1, bytes: 8044, hasAudio: true })
  })

  it('rejects a probe response that contradicts the magic bytes', async () => {
    await expect(validateMedia(wav(), { probe: async () => ({ ...wavMetadata, format: { format_name: 'mp3', duration: '1' } }) })).rejects.toMatchObject({ code: 'INVALID_MEDIA' })
  })

  it('cleans its random private file after successful validation', async () => {
    let uploadedFile
    const result = await validateMedia({ ...wav(), name: 'evil;command.wav' }, { probe: async (filePath, options) => {
      uploadedFile = filePath
      expect(path.basename(filePath)).toMatch(/^[0-9a-f-]+\.wav$/)
      expect((await readFile(filePath)).length).toBe(8044)
      if (process.platform !== 'win32') expect((await stat(path.dirname(filePath))).mode & 0o777).toBe(0o700)
      expect(options.timeout).toBeLessThanOrEqual(10000)
      expect(options.maxBuffer).toBeLessThanOrEqual(1024 * 1024)
      expect(options.args.slice(options.args.indexOf('-protocol_whitelist'), options.args.indexOf('-protocol_whitelist') + 2)).toEqual(['-protocol_whitelist', 'file'])
      return wavMetadata
    } })
    expect(result.bytes).toBe(8044)
    await expect(access(path.dirname(uploadedFile))).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('cleans files on failure and does not reveal internal error paths', async () => {
    let uploadedFile
    let caught
    try {
      await validateMedia(wav(), { probe: async filePath => {
        uploadedFile = filePath
        throw new Error(`decoder failed: ${filePath}; SECRET_INTERNAL_VALUE`)
      } })
    } catch (error) { caught = error }
    expect(caught.code).toBe('INVALID_MEDIA')
    expect(caught.message).not.toContain(uploadedFile)
    expect(caught.message).not.toContain('SECRET_INTERNAL_VALUE')
    await expect(access(path.dirname(uploadedFile))).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('reports silent video coverage from inspected streams', async () => {
    const bytes = Buffer.alloc(24)
    bytes.writeUInt32BE(24, 0)
    bytes.write('ftypisom', 4)
    const result = await validateMedia({ type: 'video', name: 'silent.mp4', data: bytes.toString('base64') }, { probe: async () => ({
      streams: [{ codec_type: 'video', codec_name: 'h264', width: 640, height: 360, duration: '2' }],
      frames: [{ media_type: 'video' }], format: { duration: '2', format_name: 'mov,mp4,m4a,3gp,3g2,mj2' }
    }) })
    expect(result).toMatchObject({ width: 640, height: 360, duration: 2, hasAudio: false, audioDecodable: false, mimeType: 'video/mp4' })
    expect(result.inspectionNote).toContain('未检测到可识别音轨')
  })

  it('keeps an unknown audio track visible when video frames are decodable', async () => {
    const bytes = Buffer.alloc(24)
    bytes.writeUInt32BE(24, 0)
    bytes.write('ftypisom', 4)
    const result = await validateMedia({ type: 'video', name: 'unknown-audio.mp4', data: bytes.toString('base64') }, { probe: async () => ({
      streams: [
        { index: 0, codec_type: 'video', codec_name: 'h264', width: 640, height: 360, duration: '2' },
        { index: 1, codec_type: 'audio', codec_name: 'unknown' }
      ],
      frames: [{ media_type: 'video', stream_index: 0 }], format: { duration: '2', format_name: 'mov,mp4,m4a,3gp,3g2,mj2' }
    }) })
    expect(result).toMatchObject({ hasAudio: true, audioDecodable: false })
    expect(result.inspectionNote).toContain('音频内容需要人工核验')
    expect(result.inspectionNote).not.toContain('未检测到')
  })

  it('requires an audio frame from every declared audio track', async () => {
    const bytes = Buffer.alloc(24)
    bytes.writeUInt32BE(24, 0)
    bytes.write('ftypisom', 4)
    const result = await validateMedia({ type: 'video', name: 'partial-audio.mp4', data: bytes.toString('base64') }, { probe: async () => ({
      streams: [
        { index: 0, codec_type: 'video', codec_name: 'h264', width: 640, height: 360, duration: '2' },
        { index: 1, codec_type: 'audio', codec_name: 'aac' },
        { index: 2, codec_type: 'audio', codec_name: 'aac' }
      ],
      frames: [{ media_type: 'video', stream_index: 0 }, { media_type: 'audio', stream_index: 1 }],
      format: { duration: '2', format_name: 'mov,mp4,m4a,3gp,3g2,mj2' }
    }) })
    expect(result).toMatchObject({ hasAudio: true, audioDecodable: false })
  })
})

describe.skipIf(!hasFfprobe)('actual ffprobe decodes WAV and checks the duration boundary', () => {
  it('decodes valid PCM audio and reads its real one-second duration', async () => {
    expect(await validateMedia({ ...wav(), duration: 999, size: 1 })).toMatchObject({ duration: 1, bytes: 8044, hasAudio: true, audioDecodable: true, width: null, height: null })
  })

  it('accepts exactly sixty seconds', async () => {
    expect((await validateMedia(wav(60))).duration).toBe(60)
  })

  it('rejects actual duration over sixty seconds despite a falsified client value', async () => {
    await expect(validateMedia({ ...wav(60.01), duration: 1 })).rejects.toMatchObject({ code: 'MEDIA_TOO_LONG' })
  })

  it('rejects undecodable content with a superficially valid WAV signature', async () => {
    const truncated = Buffer.from('RIFF\x00\x00\x00\x00WAVEgarbage', 'binary')
    await expect(validateMedia({ ...wav(), data: truncated.toString('base64') })).rejects.toMatchObject({ code: 'INVALID_MEDIA' })
  })
})
