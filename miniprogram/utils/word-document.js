// A small, dependency-free OOXML writer for the WeChat mini program runtime.
// ZIP entries are stored without compression so ArrayBuffer is the only binary API required.
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships'
const OFFICE_REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const STYLES = ['Title', 'Subtitle', 'Heading1', 'Heading2', 'Normal', 'Caption']

function codePoints(value, visit) {
  const text = String(value)
  for (let index = 0; index < text.length; index += 1) {
    let point = text.charCodeAt(index)
    if (point >= 0xd800 && point <= 0xdbff) {
      const low = text.charCodeAt(index + 1)
      if (low >= 0xdc00 && low <= 0xdfff) {
        point = 0x10000 + ((point - 0xd800) << 10) + low - 0xdc00
        index += 1
      } else point = 0xfffd
    } else if (point >= 0xdc00 && point <= 0xdfff) point = 0xfffd
    visit(point)
  }
}

function utf8(value) {
  const bytes = []
  codePoints(value, point => {
    if (point < 0x80) bytes.push(point)
    else if (point < 0x800) bytes.push(0xc0 | (point >> 6), 0x80 | (point & 0x3f))
    else if (point < 0x10000) bytes.push(0xe0 | (point >> 12), 0x80 | ((point >> 6) & 0x3f), 0x80 | (point & 0x3f))
    else bytes.push(0xf0 | (point >> 18), 0x80 | ((point >> 12) & 0x3f), 0x80 | ((point >> 6) & 0x3f), 0x80 | (point & 0x3f))
  })
  return new Uint8Array(bytes)
}

function escapeXml(value) {
  let clean = ''
  codePoints(value, point => {
    // XML 1.0 does not permit control characters or isolated UTF-16 surrogates.
    if (!((point >= 0x20 && point <= 0xd7ff) || (point >= 0xe000 && point <= 0xfffd) || point >= 0x10000 || point === 9 || point === 10 || point === 13)) point = 0xfffd
    clean += point <= 0xffff
      ? String.fromCharCode(point)
      : String.fromCharCode(0xd800 + ((point - 0x10000) >> 10), 0xdc00 + ((point - 0x10000) & 0x3ff))
  })
  return clean.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
}

function crc32(bytes) {
  let crc = 0xffffffff
  for (let index = 0; index < bytes.length; index += 1) {
    crc ^= bytes[index]
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function zipStore(parts, created) {
  const entries = parts.map(part => {
    const name = utf8(part[0])
    const data = utf8(part[1])
    return { name, data, crc: crc32(data), offset: 0 }
  })
  const localSize = entries.reduce((size, entry) => size + 30 + entry.name.length + entry.data.length, 0)
  const centralSize = entries.reduce((size, entry) => size + 46 + entry.name.length, 0)
  if (localSize + centralSize + 22 > 0xffffffff) throw new Error('Word 报告过大，无法导出')
  const output = new Uint8Array(localSize + centralSize + 22)
  const view = new DataView(output.buffer)
  let cursor = 0
  const u16 = value => { view.setUint16(cursor, value, true); cursor += 2 }
  const u32 = value => { view.setUint32(cursor, value >>> 0, true); cursor += 4 }
  const bytes = value => { output.set(value, cursor); cursor += value.length }
  // ZIP uses DOS timestamps. Use UTC so archives do not depend on the device timezone.
  const year = Math.max(1980, Math.min(2107, created.getUTCFullYear()))
  const date = ((year - 1980) << 9) | ((created.getUTCMonth() + 1) << 5) | created.getUTCDate()
  const time = (created.getUTCHours() << 11) | (created.getUTCMinutes() << 5) | Math.floor(created.getUTCSeconds() / 2)
  entries.forEach(entry => {
    entry.offset = cursor
    u32(0x04034b50); u16(20); u16(0x0800); u16(0); u16(time); u16(date)
    u32(entry.crc); u32(entry.data.length); u32(entry.data.length); u16(entry.name.length); u16(0)
    bytes(entry.name); bytes(entry.data)
  })
  entries.forEach(entry => {
    u32(0x02014b50); u16(20); u16(20); u16(0x0800); u16(0); u16(time); u16(date)
    u32(entry.crc); u32(entry.data.length); u32(entry.data.length); u16(entry.name.length)
    u16(0); u16(0); u16(0); u16(0); u32(0); u32(entry.offset); bytes(entry.name)
  })
  u32(0x06054b50); u16(0); u16(0); u16(entries.length); u16(entries.length)
  u32(centralSize); u32(localSize); u16(0)
  return output.buffer
}

function runContent(value, bold) {
  const pieces = String(value).replace(/\r\n?/g, '\n').split(/(\n|\t)/)
  const content = pieces.map(piece => piece === '\n' ? '<w:br/>' : piece === '\t' ? '<w:tab/>' : '<w:t xml:space="preserve">' + escapeXml(piece) + '</w:t>').join('')
  return '<w:r>' + (bold ? '<w:rPr><w:b/><w:bCs/></w:rPr>' : '') + content + '</w:r>'
}

function paragraph(item) {
  const entry = item && typeof item === 'object' ? item : { text: item }
  const style = STYLES.indexOf(entry.style) >= 0 ? entry.style : 'Normal'
  return '<w:p><w:pPr><w:pStyle w:val="' + style + '"/></w:pPr>' + runContent(entry.text == null ? '' : entry.text, entry.bold === true) + '</w:p>'
}

function stylesXml() {
  const font = '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="宋体" w:cs="Calibri"/>'
  const style = (id, name, size, spacing, before, after, bold) => '<w:style w:type="paragraph" w:styleId="' + id + '"' + (id === 'Normal' ? ' w:default="1"' : '') + '><w:name w:val="' + name + '"/>' + (id !== 'Normal' ? '<w:basedOn w:val="Normal"/>' : '') + '<w:next w:val="Normal"/><w:qFormat/><w:pPr>' + (before || '') + spacing + (after || '') + '</w:pPr><w:rPr>' + font + (bold ? '<w:b/><w:bCs/>' : '') + '<w:color w:val="000000"/><w:sz w:val="' + size + '"/><w:szCs w:val="' + size + '"/></w:rPr></w:style>'
  const keep = '<w:keepNext/><w:keepLines/>'
  return XML + '<w:styles xmlns:w="' + WORD_NS + '"><w:docDefaults><w:rPrDefault><w:rPr>' + font + '<w:color w:val="000000"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="zh-CN" w:eastAsia="zh-CN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:widowControl/><w:spacing w:after="80" w:line="320" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    style('Normal', 'Normal', 22, '<w:spacing w:after="80" w:line="320" w:lineRule="auto"/>', '<w:widowControl/>', '', false) +
    style('Title', 'Title', 44, '<w:spacing w:before="0" w:after="200"/>', keep, '', true) +
    style('Subtitle', 'Subtitle', 22, '<w:spacing w:after="180"/>', keep, '', false) +
    style('Heading1', 'heading 1', 30, '<w:spacing w:before="240" w:after="100"/>', keep, '<w:outlineLvl w:val="0"/>', true) +
    style('Heading2', 'heading 2', 25, '<w:spacing w:before="160" w:after="80"/>', keep, '<w:outlineLvl w:val="1"/>', true) +
    style('Caption', 'caption', 20, '<w:spacing w:after="80"/>', '', '', false) + '</w:styles>'
}

/** Create a real .docx as ArrayBuffer, suitable for wx.getFileSystemManager().writeFile. */
function createWordDocument(options) {
  const input = options || {}
  if (input.paragraphs != null && !Array.isArray(input.paragraphs)) throw new TypeError('Word 报告段落必须为数组')
  const created = input.createdAt == null ? new Date() : new Date(input.createdAt)
  if (!Number.isFinite(created.getTime())) throw new TypeError('Word 报告创建时间无效')
  const iso = created.toISOString()
  const title = input.title == null || input.title === '' ? '言合内容审核报告' : String(input.title)
  const document = XML + '<w:document xmlns:w="' + WORD_NS + '" xmlns:r="' + OFFICE_REL_NS + '"><w:body>' + paragraph({ text: title, style: 'Title' }) + (input.paragraphs || []).map(paragraph).join('') + '<w:sectPr><w:footerReference w:type="default" r:id="rIdFooter1"/><w:pgSz w:w="12240" w:h="15840" w:orient="portrait"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>'
  const overrides = [['/word/document.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml'], ['/word/styles.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml'], ['/word/footer1.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml'], ['/docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml'], ['/docProps/app.xml', 'application/vnd.openxmlformats-officedocument.extended-properties+xml']]
  const contentTypes = XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' + overrides.map(item => '<Override PartName="' + item[0] + '" ContentType="' + item[1] + '"/>').join('') + '</Types>'
  const relationships = (items) => XML + '<Relationships xmlns="' + REL_NS + '">' + items.map(item => '<Relationship Id="' + item[0] + '" Type="' + item[1] + '" Target="' + item[2] + '"/>').join('') + '</Relationships>'
  const core = XML + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + escapeXml(title) + '</dc:title><dc:creator>言合</dc:creator><cp:lastModifiedBy>言合</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">' + iso + '</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">' + iso + '</dcterms:modified></cp:coreProperties>'
  const app = XML + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>言合</Application><AppVersion>1.0</AppVersion></Properties>'
  const footer = XML + '<w:ftr xmlns:w="' + WORD_NS + '"><w:p><w:pPr><w:pStyle w:val="Caption"/><w:jc w:val="center"/></w:pPr><w:r><w:t xml:space="preserve">第 </w:t></w:r><w:fldSimple w:instr="PAGE"><w:r><w:t>1</w:t></w:r></w:fldSimple><w:r><w:t xml:space="preserve"> 页</w:t></w:r></w:p></w:ftr>'
  return zipStore([
    ['[Content_Types].xml', contentTypes],
    ['_rels/.rels', relationships([['rId1', OFFICE_REL_NS + '/officeDocument', 'word/document.xml'], ['rId2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'], ['rId3', OFFICE_REL_NS + '/extended-properties', 'docProps/app.xml']])],
    ['docProps/core.xml', core], ['docProps/app.xml', app], ['word/document.xml', document], ['word/styles.xml', stylesXml()],
    ['word/_rels/document.xml.rels', relationships([['rIdStyles', OFFICE_REL_NS + '/styles', 'styles.xml'], ['rIdFooter1', OFFICE_REL_NS + '/footer', 'footer1.xml']])],
    ['word/footer1.xml', footer]
  ], created)
}

module.exports = { createWordDocument }
