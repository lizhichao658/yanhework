/**
 * 把原文切成「普通段 / 命中段」序列，用于渲染高亮。
 * 区间可能乱序或越界，这里统一做夹取与截断。
 */
export function buildSegments(text, violations) {
  if (typeof text !== 'string' || text.length === 0) return []

  const list = (violations || [])
    .filter((v) => v && Number.isFinite(v.start) && Number.isFinite(v.end) && v.end > v.start)
    .map((v) => ({
      start: Math.max(0, Math.min(text.length, v.start)),
      end: Math.max(0, Math.min(text.length, v.end)),
      riskLevel: v.riskLevel,
      violationId: v.violationId
    }))
    .filter((v) => v.end > v.start)
    .sort((a, b) => a.start - b.start)

  const segs = []
  let cursor = 0

  list.forEach((v) => {
    const start = Math.max(cursor, v.start)
    if (start > cursor) {
      segs.push({ text: text.slice(cursor, start), riskLevel: null, violationId: null })
    }
    if (v.end > start) {
      segs.push({ text: text.slice(start, v.end), riskLevel: v.riskLevel, violationId: v.violationId })
      cursor = v.end
    }
  })

  if (cursor < text.length) {
    segs.push({ text: text.slice(cursor), riskLevel: null, violationId: null })
  }

  return segs
}
