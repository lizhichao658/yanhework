const RISK_WEIGHT = { high: 3, medium: 2, low: 1 }
const CATEGORIES = [
  'absolute_term', 'efficacy_claim', 'data_claim', 'heritage_claim',
  'medical_claim', 'certification', 'price_claim', 'platform_restricted',
  'superstition', 'discriminatory', 'competitor_misuse'
]
const RISK_LEVELS = ['high', 'medium', 'low']
const REQUIRED_STRING_FIELDS = ['id', 'category', 'categoryName', 'riskLevel', 'lawRef', 'reason', 'suggestion']
const MAX_INPUT_LENGTH = 3000

function validateDictionary(dict) {
  const errors = []
  if (!dict || typeof dict !== 'object') return { ok: false, errors: ['词库不是对象'] }
  if (typeof dict.version !== 'string' || dict.version.length === 0) errors.push('缺少 version')
  if (typeof dict.updated !== 'string' || dict.updated.length === 0) errors.push('缺少 updated')
  if (!Array.isArray(dict.entries) || dict.entries.length === 0) {
    errors.push('entries 必须是非空数组')
    return { ok: false, errors }
  }

  const seen = {}
  dict.entries.forEach((entry, index) => {
    const at = 'entries[' + index + ']'
    if (!entry || typeof entry !== 'object') {
      errors.push(at + ' 不是对象')
      return
    }
    REQUIRED_STRING_FIELDS.forEach((field) => {
      if (typeof entry[field] !== 'string' || entry[field].trim().length === 0) {
        errors.push(at + '.' + field + ' 缺失或为空')
      }
    })
    if (typeof entry.id === 'string' && entry.id.length > 0) {
      if (seen[entry.id]) errors.push(at + '.id 重复：' + entry.id)
      seen[entry.id] = true
    }
    if (typeof entry.category === 'string' && CATEGORIES.indexOf(entry.category) === -1) {
      errors.push(at + '.category 未知：' + entry.category)
    }
    if (typeof entry.riskLevel === 'string' && RISK_LEVELS.indexOf(entry.riskLevel) === -1) {
      errors.push(at + '.riskLevel 未知：' + entry.riskLevel)
    }
    if (!Array.isArray(entry.patterns) || entry.patterns.length === 0) {
      errors.push(at + '.patterns 必须是非空数组')
    } else if (!entry.patterns.every((part) => typeof part === 'string' && part.length > 0)) {
      errors.push(at + '.patterns 含非字符串或空串')
    }
    const mode = entry.matchMode === undefined ? 'substring' : entry.matchMode
    if (mode !== 'substring' && mode !== 'regex') errors.push(at + '.matchMode 未知：' + entry.matchMode)
    if (mode === 'regex' && Array.isArray(entry.patterns)) {
      entry.patterns.forEach((pattern) => {
        try { new RegExp(pattern) } catch (error) { errors.push(at + ' 正则无法编译：' + pattern) }
      })
    }
    if (entry.riskLevel === 'medium' && entry.needManualCheck !== true) {
      errors.push(at + ' medium 风险词条必须 needManualCheck: true')
    }
  })
  return { ok: errors.length === 0, errors }
}

function findMatches(text, entry) {
  const mode = entry.matchMode === undefined ? 'substring' : entry.matchMode
  const hits = []
  if (mode === 'substring') {
    entry.patterns.forEach((pattern) => {
      let from = 0
      while (true) {
        const at = text.indexOf(pattern, from)
        if (at === -1) break
        hits.push({ start: at, end: at + pattern.length, matchedText: text.slice(at, at + pattern.length), entry })
        from = at + 1
      }
    })
  } else {
    entry.patterns.forEach((pattern) => {
      const regex = new RegExp(pattern, 'g')
      let match
      while ((match = regex.exec(text)) !== null) {
        if (match[0].length === 0) {
          regex.lastIndex += 1
          continue
        }
        hits.push({ start: match.index, end: match.index + match[0].length, matchedText: match[0], entry })
      }
    })
  }
  return hits
}

function dedupe(hits) {
  const sorted = hits.slice().sort((a, b) => a.start !== b.start ? a.start - b.start : b.end - a.end)
  const kept = []
  sorted.forEach((hit) => {
    const last = kept[kept.length - 1]
    if (!last) {
      kept.push(hit)
      return
    }
    if (hit.start === last.start && hit.end === last.end) {
      const hitWeight = RISK_WEIGHT[hit.entry.riskLevel] || 0
      const lastWeight = RISK_WEIGHT[last.entry.riskLevel] || 0
      if (hitWeight > lastWeight || (hitWeight === lastWeight && hit.entry.id < last.entry.id)) {
        kept[kept.length - 1] = hit
      }
      return
    }
    if (hit.start < last.end) {
      if (hit.end - hit.start > last.end - last.start) kept[kept.length - 1] = hit
      return
    }
    kept.push(hit)
  })
  return kept
}

const MARKETING_SIGNALS = ['元', '￥', '¥', '折', '优惠', '促销', '限时', '抢购', '购买', '下单', '包邮', '咨询', '加盟', '合作', '电话', '联系', '预约', '免费', '新品', '上市', '品牌']
function detectMarketing(text, violations) {
  if (violations && violations.length > 0) return true
  return MARKETING_SIGNALS.some((signal) => text.indexOf(signal) !== -1)
}

function createEngine(dictionary) {
  const check = validateDictionary(dictionary)
  if (!check.ok) throw new Error('词库校验未通过：' + check.errors.join('; '))
  const entries = dictionary.entries

  function analyze(text, options) {
    const scene = options && options.scene
    const source = typeof text === 'string' ? text : ''
    const empty = {
      ok: true,
      dictionaryVersion: dictionary.version,
      isMarketingContent: false,
      violations: [],
      summary: { total: 0, high: 0, medium: 0, low: 0 }
    }
    if (source.length === 0) return empty

    const applicable = entries.filter((entry) => {
      if (!Array.isArray(entry.scenes) || entry.scenes.length === 0) return true
      return scene !== undefined && entry.scenes.indexOf(scene) !== -1
    })
    let hits = []
    applicable.forEach((entry) => { hits = hits.concat(findMatches(source, entry)) })

    const violations = dedupe(hits).map((hit) => ({
      entryId: hit.entry.id,
      violationId: hit.entry.id + '@' + hit.start + '-' + hit.end,
      matchedText: hit.matchedText,
      start: hit.start,
      end: hit.end,
      category: hit.entry.category,
      categoryName: hit.entry.categoryName,
      riskLevel: hit.entry.riskLevel,
      lawRef: hit.entry.lawRef,
      reason: hit.entry.reason,
      suggestion: hit.entry.suggestion,
      needManualCheck: hit.entry.needManualCheck === true || (hit.entry.riskLevel === 'high' && hit.matchedText.length <= 2)
    }))
    const summary = { total: violations.length, high: 0, medium: 0, low: 0 }
    violations.forEach((violation) => {
      if (summary[violation.riskLevel] !== undefined) summary[violation.riskLevel] += 1
    })
    return {
      ok: true,
      dictionaryVersion: dictionary.version,
      isMarketingContent: detectMarketing(source, violations),
      violations,
      summary
    }
  }
  return { version: dictionary.version, analyze }
}

module.exports = { createEngine, validateDictionary, detectMarketing, MAX_INPUT_LENGTH }
