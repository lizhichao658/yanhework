'use strict'

// 按规则命中召回法条原文，作为模型上下文与结果中的“参考依据”。
// 只做检索与裁剪，不改写条文；引用解析失败的规则直接跳过，不猜测。

const registry = require('./law-registry.cjs')

const MAX_ARTICLES = 4
const MAX_ARTICLE_CHARS = 480
const MAX_TOTAL_CHARS = 1600

function trim(text) {
  if (text.length <= MAX_ARTICLE_CHARS) return text
  return text.slice(0, MAX_ARTICLE_CHARS - 1) + '…'
}

function buildLawContext(violations) {
  if (!Array.isArray(violations) || violations.length === 0) return null
  const seenRefs = new Set()
  const seenArticles = new Set()
  const articles = []
  let total = 0
  let requested = 0

  for (const violation of violations) {
    const ref = violation && violation.lawRef
    if (!ref || seenRefs.has(ref)) continue
    seenRefs.add(ref)
    requested += 1
    const resolved = registry.resolve(ref)
    if (!resolved.ok) continue
    for (const part of resolved.parts) {
      const key = part.law.id + '#' + part.article.id
      if (seenArticles.has(key) || part.article.textType !== 'exact') continue
      const text = trim(part.article.text)
      if (total + text.length > MAX_TOTAL_CHARS || articles.length >= MAX_ARTICLES) continue
      seenArticles.add(key)
      articles.push({
        law: part.law.short,
        lawName: part.law.name,
        article: part.article.article,
        articleId: part.article.id,
        version: part.law.version,
        effectiveDate: part.law.effectiveDate,
        sourceUrl: part.law.sourceUrl,
        text
      })
      total += text.length
    }
    if (articles.length >= MAX_ARTICLES) break
  }

  if (articles.length === 0) return null
  return { version: registry.stats().version, requested, articles, truncated: articles.length >= MAX_ARTICLES }
}

module.exports = { buildLawContext, MAX_ARTICLES, MAX_ARTICLE_CHARS, MAX_TOTAL_CHARS }
