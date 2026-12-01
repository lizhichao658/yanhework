import { describe, it, expect } from 'vitest'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'

const require = createRequire(import.meta.url)
const { createWordDocument } = require('../miniprogram/utils/word-document')
const fixedDate = '2026-10-24T02:03:04.000Z'

// Independent ZIP reader: validate the central directory, local headers and CRC
// rather than accepting an archive solely because it begins with the PK signature.
function readZip(arrayBuffer) {
  const archive = Buffer.from(arrayBuffer)
  const end = archive.length - 22
  expect(archive.readUInt32LE(end)).toBe(0x06054b50)
  expect(archive.readUInt16LE(end + 4)).toBe(0)
  expect(archive.readUInt16LE(end + 6)).toBe(0)
  const count = archive.readUInt16LE(end + 10)
  expect(archive.readUInt16LE(end + 8)).toBe(count)
  expect(archive.readUInt16LE(end + 20)).toBe(0)
  const start = archive.readUInt32LE(end + 16)
  expect(start + archive.readUInt32LE(end + 12)).toBe(end)
  const crcTable = Array.from({ length: 256 }, (_, index) => {
    let value = index
    for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    return value >>> 0
  })
  const checksum = data => {
    let value = 0xffffffff
    for (const byte of data) value = (value >>> 8) ^ crcTable[(value ^ byte) & 255]
    return (value ^ 0xffffffff) >>> 0
  }
  const files = {}
  let position = start
  let localEnd = 0
  for (let index = 0; index < count; index += 1) {
    expect(archive.readUInt32LE(position)).toBe(0x02014b50)
    expect(archive.readUInt16LE(position + 8)).toBe(0x0800)
    expect(archive.readUInt16LE(position + 10)).toBe(0)
    const crc = archive.readUInt32LE(position + 16)
    const size = archive.readUInt32LE(position + 20)
    expect(archive.readUInt32LE(position + 24)).toBe(size)
    const nameLength = archive.readUInt16LE(position + 28)
    const extraLength = archive.readUInt16LE(position + 30)
    const commentLength = archive.readUInt16LE(position + 32)
    const local = archive.readUInt32LE(position + 42)
    expect(local).toBe(localEnd)
    const name = archive.subarray(position + 46, position + 46 + nameLength).toString('utf8')
    expect(files[name]).toBeUndefined()
    expect(archive.readUInt32LE(local)).toBe(0x04034b50)
    expect(archive.readUInt16LE(local + 6)).toBe(0x0800)
    expect(archive.readUInt16LE(local + 8)).toBe(0)
    expect(archive.readUInt32LE(local + 14)).toBe(crc)
    expect(archive.readUInt32LE(local + 18)).toBe(size)
    expect(archive.readUInt32LE(local + 22)).toBe(size)
    expect(archive.readUInt16LE(local + 26)).toBe(nameLength)
    const localExtra = archive.readUInt16LE(local + 28)
    expect(archive.subarray(local + 30, local + 30 + nameLength).toString('utf8')).toBe(name)
    const dataStart = local + 30 + nameLength + localExtra
    const data = archive.subarray(dataStart, dataStart + size)
    expect(checksum(data)).toBe(crc)
    expect(data.toString('utf8')).not.toContain('\ufffd\ufffd')
    files[name] = data.toString('utf8')
    localEnd = dataStart + size
    position += 46 + nameLength + extraLength + commentLength
  }
  expect(position).toBe(end)
  expect(localEnd).toBe(start)
  return files
}

describe('offline Word document writer', () => {
  it('creates all OOXML parts in a valid store ZIP with matching CRC and directory offsets', () => {
    const result = createWordDocument({ title: '言合内容审核报告', createdAt: fixedDate, paragraphs: [{ text: '本次审核仍有待人工核验的事项。' }] })
    expect(result).toBeInstanceOf(ArrayBuffer)
    const files = readZip(result)
    expect(Object.keys(files).sort()).toEqual(['[Content_Types].xml', '_rels/.rels', 'docProps/app.xml', 'docProps/core.xml', 'word/_rels/document.xml.rels', 'word/document.xml', 'word/footer1.xml', 'word/styles.xml'].sort())
    expect(files['[Content_Types].xml']).toContain('wordprocessingml.document.main+xml')
    expect(files['_rels/.rels']).toContain('Target="word/document.xml"')
    expect(files['word/_rels/document.xml.rels']).toContain('Id="rIdFooter1"')
    expect(files['word/document.xml']).toContain('r:id="rIdFooter1"')
    expect(files['word/footer1.xml']).toContain('w:instr="PAGE"')
    expect(files['docProps/core.xml']).toContain('<dc:title>言合内容审核报告</dc:title>')
    expect(files['docProps/core.xml']).toContain('>' + fixedDate + '</dcterms:created>')
  })

  it('preserves Chinese, emoji and non-BMP text while escaping XML in body and metadata', () => {
    const text = '非遗 糕点😀𠀀 & <待核验> "原文" \'记录\''
    const files = readZip(createWordDocument({ title: text, createdAt: fixedDate, paragraphs: [{ text }] }))
    const escaped = '非遗 糕点😀𠀀 &amp; &lt;待核验&gt; &quot;原文&quot; &apos;记录&apos;'
    expect(files['word/document.xml']).toContain(escaped)
    expect(files['docProps/core.xml']).toContain(escaped)
    expect(files['word/document.xml']).not.toContain('<待核验>')
    expect(files['word/document.xml'].match(/w:pStyle w:val="Title"/g)).toHaveLength(1)
  })

  it('replaces isolated surrogates and forbidden XML 1.0 controls without losing adjacent text', () => {
    const files = readZip(createWordDocument({ createdAt: fixedDate, paragraphs: [{ text: '甲\ud800乙\udfff丙\u0000丁\u0001戊\ufffe己\uffff庚' }] }))
    expect(files['word/document.xml']).toContain('甲\ufffd乙\ufffd丙\ufffd丁\ufffd戊\ufffd己\ufffd庚')
    expect(files['word/document.xml']).not.toContain('\u0000')
    expect(files['word/document.xml']).not.toContain('\ud800')
  })

  it('creates native Word line breaks and tabs and preserves whitespace', () => {
    const files = readZip(createWordDocument({ createdAt: fixedDate, paragraphs: [{ text: '  首行\r\n次行\r末行\n\t缩进  ' }] }))
    expect(files['word/document.xml'].match(/<w:br\/>/g)).toHaveLength(3)
    expect(files['word/document.xml']).toContain('<w:tab/>')
    expect(files['word/document.xml']).toContain('<w:t xml:space="preserve">  首行</w:t>')
    expect(files['word/document.xml']).toContain('<w:t xml:space="preserve">缩进  </w:t>')
    expect(files['word/document.xml']).not.toContain('\r')
  })

  it('uses black semantic styles, readable body type, Letter portrait margins and heading keep rules', () => {
    const paragraphs = ['Subtitle', 'Heading1', 'Heading2', 'Normal', 'Caption'].map(style => ({ text: style, style }))
    const files = readZip(createWordDocument({ createdAt: fixedDate, paragraphs }))
    expect(files['word/document.xml']).toContain('<w:pgSz w:w="12240" w:h="15840" w:orient="portrait"/>')
    expect(files['word/document.xml']).toContain('<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"')
    for (const style of ['Title', 'Subtitle', 'Heading1', 'Heading2', 'Normal', 'Caption']) {
      expect(files['word/document.xml']).toContain('<w:pStyle w:val="' + style + '"/>')
      const block = files['word/styles.xml'].match(new RegExp('<w:style[^>]*w:styleId="' + style + '"[\\s\\S]*?</w:style>'))[0]
      expect(block).toContain('<w:color w:val="000000"/>')
      if (style === 'Title' || style.startsWith('Heading')) expect(block).toContain('<w:keepNext/><w:keepLines/>')
      if (style === 'Normal') expect(block).toContain('<w:sz w:val="22"/>')
    }
    expect(files['word/styles.xml']).toContain('w:eastAsia="宋体"')
    expect(files['word/styles.xml']).not.toMatch(/themeColor|pBdr|w:u /)
    expect(files['word/document.xml']).not.toContain('<w:tbl>')
  })

  it('supports bold lead-ins and ignores unknown styles rather than interpolating them as XML', () => {
    const files = readZip(createWordDocument({ createdAt: fixedDate, paragraphs: [{ text: '请核对授权文件。', bold: true, style: '\"/><evil/>' }] }))
    expect(files['word/document.xml']).toContain('<w:rPr><w:b/><w:bCs/></w:rPr>')
    expect(files['word/document.xml']).toContain('<w:pStyle w:val="Normal"/>')
    expect(files['word/document.xml']).not.toContain('<evil')
  })

  it('works with no Node, browser, TextEncoder, Buffer, or wx APIs in the runtime', () => {
    const source = fs.readFileSync(path.resolve('miniprogram/utils/word-document.js'), 'utf8')
    const scope = { module: { exports: {} }, Buffer: undefined, TextEncoder: undefined, wx: undefined, window: undefined, document: undefined }
    vm.runInNewContext(source, scope)
    const result = scope.module.exports.createWordDocument({ title: '离线测试', createdAt: fixedDate, paragraphs: [{ text: '中文也能离线导出😀' }] })
    const files = readZip(result)
    expect(files['word/document.xml']).toContain('中文也能离线导出😀')
  })

  it('validates paragraph collections and dates, and supplies a useful title for an empty report', () => {
    expect(() => createWordDocument({ paragraphs: 'wrong' })).toThrow('段落必须为数组')
    expect(() => createWordDocument({ paragraphs: [], createdAt: 'invalid' })).toThrow('创建时间无效')
    const files = readZip(createWordDocument({ paragraphs: [], createdAt: fixedDate }))
    expect(files['word/document.xml']).toContain('言合内容审核报告')
  })

  it('produces stable bytes for the same report and timestamp, including multi-page sized input', () => {
    const input = { title: '多段报告', createdAt: fixedDate, paragraphs: Array.from({ length: 180 }, (_, index) => ({ text: '第 ' + index + ' 项待核验 中文与 emoji 😀 ' + '证据说明。'.repeat(8) })) }
    const first = createWordDocument(input)
    expect(Buffer.from(first).equals(Buffer.from(createWordDocument(input)))).toBe(true)
    const files = readZip(first)
    expect(files['word/document.xml']).toContain('第 179 项待核验')
    expect(files['word/document.xml'].match(/<w:p>/g)).toHaveLength(181)
  })
})
