'use strict'

// 对模型输出里的法条引用做回验：
// 1) 引用必须能在 src/core/laws.json 找到法规与条款；
// 2) 引用必须属于本次检索注入的条款（不能引用未提供的“记忆中的法条”）；
// 3) 找不到依据或自相矛盾时，落成人工待办，而不是让结论直接通过。
// 只做文本引用识别，不改变模型原文；误报由人工在待办里处理。

const registry = require('./law-registry.cjs')

const ARTICLE = '第[〇一二三四五六七八九十百千零两0-9]+条'
const SHORTS = registry.DATA.laws
  .map(function (law) { return law.short })
  .sort(function (a, b) { return b.length - a.length })
  .map(function (value) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') })
  .join('|')
const CITATION_RE = new RegExp('《([^》]{2,40})》\\s*(' + ARTICLE + ')|(' + SHORTS + ')\\s*(' + ARTICLE + ')', 'g')

const FIELDS = {
  findings: ['title', 'reason', 'suggestion'],
  manualChecks: ['title', 'reason', 'action']
}

function citationsIn(text) {
  const found = []
  if (typeof text !== 'string' || !text) return found
  CITATION_RE.lastIndex = 0
  let match
  while ((match = CITATION_RE.exec(text))) {
    const law = (match[1] || match[3] || '').trim()
    const article = (match[2] || match[4] || '').trim()
    if (law && article) found.push({ law: law, article: article, raw: match[0] })
  }
  return found
}

function contextIndex(lawContext) {
  const index = new Set()
  const articles = lawContext && Array.isArray(lawContext.articles) ? lawContext.articles : []
  for (const item of articles) {
    const law = registry.normalizeLawName(item.lawName || item.law)
    index.add(law + '#' + registry.normalize(item.article))
  }
  return index
}

function collect(result) {
  const list = []
  for (const group of Object.keys(FIELDS)) {
    for (const item of result[group] || []) {
      for (const field of FIELDS[group]) {
        for (const citation of citationsIn(item[field])) {
          list.push({ group: group, id: item.id, field: field, law: citation.law, article: citation.article, raw: citation.raw })
        }
      }
    }
  }
  return list
}

function applyCitationPolicy(result, lawContext, violations) {
  const issues = []
  const seen = new Set()
  const allowed = contextIndex(lawContext)
  const hasContext = !!(lawContext && Array.isArray(lawContext.articles) && lawContext.articles.length)

  for (const citation of collect(result)) {
    const found = registry.findByCitation(citation.law, citation.article)
    const lawKey = registry.normalizeLawName(citation.law) + '#' + registry.normalize(citation.article)
    let type = null
    let message = ''
    if (!found) {
      type = 'unregistered'
      message = '登记表中没有“' + citation.law + citation.article + '”，无法核对版本与现行有效性。'
    } else if (found.ok === false && found.superseded) {
      type = 'superseded'
      message = found.superseded
    } else if (found.ok && !hasContext) {
      type = 'unsupported'
      message = '本次没有检索到法条原文，模型不应自行引用条款。'
    } else if (found.ok && hasContext && !allowed.has(lawKey)) {
      type = 'not_retrieved'
      message = '该条款不在本次规则命中的参考法条内，模型不应自行引用。'
    }
    if (!type) continue
    const key = citation.group + '|' + (citation.id || '') + '|' + lawKey + '|' + type
    if (seen.has(key)) continue
    seen.add(key)
    issues.push({
      type: type,
      law: citation.law,
      article: citation.article,
      group: citation.group,
      id: citation.id || null,
      field: citation.field,
      raw: citation.raw,
      message: message
    })
  }

  const needsFallback = !hasContext && issues.length === 0 && (violations || []).some(function (item) { return item && item.lawRef })
  if (needsFallback) {
    issues.push({
      type: 'no_context',
      law: null,
      article: null,
      group: 'manualChecks',
      id: null,
      field: null,
      raw: '',
      message: '规则命中了法条，但本次没有检索到可用的条文原文，无法据此解释依据。'
    })
  }

  if (issues.length === 0) return { issues: [], added: 0 }

  result.citationIssues = issues
  let added = 0
  issues.forEach(function (issue, index) {
    if (issue.type === 'no_context') {
      result.manualChecks.push({
        id: 'LAW-CONTEXT-MISSING',
        reasonCode: 'LAW_CONTEXT_UNAVAILABLE',
        title: '未能检索到法条原文',
        reason: issue.message,
        action: '请人工核对规则命中的法规条款，或删除无法核对的依据表述。',
        location: { type: 'wholeAsset', label: '规则依据' }
      })
      added += 1
      return
    }
    result.manualChecks.push({
      id: 'LAW-CITE-' + (index + 1),
      reasonCode: 'LAW_CITATION_REVIEW',
      title: '核对法条引用：' + issue.law + issue.article,
      reason: issue.message + '（出现在' + (issue.group === 'findings' ? '风险线索' : '人工待办') + '的“' + issue.field + '”中）',
      action: '请对照官方文本核对该引用；无法核实时删除引用，只保留可回溯的事实描述。',
      location: { type: 'wholeAsset', label: 'AI 输出引用' }
    })
    added += 1
  })
  return { issues: issues, added: added }
}

module.exports = { applyCitationPolicy, citationsIn, contextIndex, CITATION_RE }
