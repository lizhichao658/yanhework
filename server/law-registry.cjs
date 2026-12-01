'use strict'

// 法规引用登记表的只读查询层。
// 目的不是替代法律检索，而是让规则库的每一条 lawRef 都能被核对：
// 法规名称、版本、条款是否存在，以及是否引用了已废止/已改号的条款。

const fs = require('fs')
const path = require('path')

const DATA = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'src', 'core', 'laws.json'), 'utf8')
)

const LAWS = new Map(DATA.laws.map(function (law) { return [law.id, law] }))
const ARTICLES = new Map(DATA.articles.map(function (article) { return [article.id, article] }))

function normalize(value) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim()
}

function getLaw(id) {
  return LAWS.get(id) || null
}

function getArticle(id) {
  return ARTICLES.get(id) || null
}

function resolve(ref) {
  const key = normalize(ref)
  if (!key) return { ok: false, ref: key, issues: [{ type: 'empty', message: 'lawRef 为空' }] }

  if (Object.prototype.hasOwnProperty.call(DATA.deprecatedRefs, key)) {
    return {
      ok: false,
      ref: key,
      deprecated: true,
      issues: [{ type: 'deprecated', message: DATA.deprecatedRefs[key] }]
    }
  }

  const entry = DATA.refs[key]
  if (!entry) {
    return { ok: false, ref: key, issues: [{ type: 'unregistered', message: 'lawRef 未登记到 src/core/laws.json' }] }
  }

  const issues = []
  const parts = []
  for (const part of entry.parts || []) {
    const law = getLaw(part.lawId)
    const article = getArticle(part.articleId)
    if (!law) {
      issues.push({ type: 'missing_law', message: '法规不存在：' + part.lawId })
      continue
    }
    if (!article) {
      issues.push({ type: 'missing_article', message: '条款不存在：' + part.articleId })
      continue
    }
    if (article.lawId !== law.id) {
      issues.push({ type: 'mismatch', message: article.id + ' 不属于 ' + law.id })
    }
    if (law.supersededArticles && law.supersededArticles[article.article]) {
      issues.push({
        type: 'superseded',
        law: law.short,
        article: article.article,
        message: law.supersededArticles[article.article]
      })
    }
    for (const item of part.items || []) {
      if (article.items && !article.items[item]) {
        issues.push({ type: 'missing_item', message: article.article + ' 无 ' + item })
      }
    }
    parts.push({ law: law, article: article, items: part.items || [] })
  }

  return { ok: issues.length === 0, ref: key, parts: parts, issues: issues }
}

function normalizeLawName(value) {
  return normalize(value).replace(/^中华人民共和国/, '').replace(/[《》]/g, '')
}

function findByCitation(lawName, articleText) {
  const targetLaw = normalizeLawName(lawName)
  const targetArticle = normalize(articleText)
  if (!targetLaw || !targetArticle) return null
  const law = DATA.laws.find(function (item) {
    return normalizeLawName(item.short) === targetLaw || normalizeLawName(item.name) === targetLaw
  })
  if (!law) return null
  const superseded = law.supersededArticles && law.supersededArticles[targetArticle]
  if (superseded) return { ok: false, law: law, article: null, superseded: superseded }
  const article = DATA.articles.find(function (item) {
    return item.lawId === law.id && normalize(item.article) === targetArticle
  })
  return article ? { ok: true, law: law, article: article } : null
}

function audit(refs) {
  return (refs || []).map(function (ref) {
    return resolve(ref)
  })
}

function stats() {
  return {
    version: DATA.version,
    laws: DATA.laws.length,
    articles: DATA.articles.length,
    refs: Object.keys(DATA.refs).length,
    deprecated: Object.keys(DATA.deprecatedRefs || {}).length
  }
}

module.exports = { resolve, audit, stats, getLaw, getArticle, normalize, normalizeLawName, findByCitation, DATA }
