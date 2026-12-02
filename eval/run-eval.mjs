#!/usr/bin/env node
// 言合评测脚本：把标注用例跑过审核服务，计算线索级召回/精确率与案例级检出率。
// 用法：
//   node eval/run-eval.mjs --replay <dir> [--out eval/report-xxx.md]
//   node eval/run-eval.mjs --base-url http://127.0.0.1:8009 [--token xxx] [--out ...]
// replay 目录下文件名约定：<caseId>-run.json，内容为 {data:{findings,manualTasks}} 或同结构。

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createEngine } from '../src/core/rule-engine.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')

function displayDir(dir) {
  const rel = path.relative(root, dir)
  return rel.startsWith('..') ? path.basename(dir) : rel
}

function arg(name, fallback = '') {
  const i = process.argv.indexOf('--' + name)
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback
}

const casesFile = arg('cases', path.join(here, 'cases.json'))
const replayDir = arg('replay', '')
const baseUrl = arg('base-url', '').replace(/\/$/, '')
const token = arg('token', '')
const only = arg('only', '').split(',').map(s => s.trim()).filter(Boolean)
const limit = Number(arg('limit', '0')) || 0
const estimate = process.argv.includes('--estimate')
const validateOnly = process.argv.includes('--validate')
const ruleMode = process.argv.includes('--rules')
const ruleEngine = ruleMode ? createEngine(JSON.parse(fs.readFileSync(path.join(root, 'src', 'core', 'dictionary.json'), 'utf8'))) : null
const outFile = arg('out', path.join(here, 'report-' + new Date().toISOString().slice(0, 10) + '.md'))
const rawDir = arg('raw', '')
const resumeDir = arg('resume', '')
const gapMs = Number(arg('gap', '1200')) || 0
const retries = Number(arg('retries', '2')) || 0

function norm(value) {
  return String(value == null ? '' : value)
    .replace(/[\s\u3000]+/g, '')
    .replace(/[，。！？、；：""''（）()【】\[\]!?.,;:]/g, '')
    .toLowerCase()
}

function findingText(item) {
  return [item.quote, item.title, item.reason, item.suggestion, item.lawRef].filter(Boolean).join('\n')
}

function manualText(item) {
  return [item.title, item.reason, item.action, item.reasonCode].filter(Boolean).join('\n')
}

function pick(doc) {
  const data = doc && doc.data && typeof doc.data === 'object' ? doc.data : doc
  const findings = Array.isArray(data && data.findings) ? data.findings : []
  const manualTasks = Array.isArray(data && data.manualTasks) ? data.manualTasks : []
  return { findings, manualTasks, status: data && data.status }
}

async function runHttp(item) {
  let last
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(baseUrl + '/api/review', {
        method: 'POST',
        headers: Object.assign({ 'content-type': 'application/json' }, token ? { 'x-yanhe-token': token } : {}),
        body: JSON.stringify({ text: item.text, scene: item.scene })
      })
      const body = await response.json().catch(() => ({}))
      if (response.ok && body.ok) return body.result
      const code = (body.error && body.error.code) || ('HTTP_' + response.status)
      const message = (body.error && body.error.message) || ''
      last = new Error(code + ' ' + message)
      const retryable = response.status === 429 || response.status >= 500 || /429|RATE_LIMIT|timeout|超时|未完成/i.test(code + ' ' + message)
      if (!retryable || attempt === retries) throw last
    } catch (error) {
      last = error
      const retryable = /fetch failed|terminated|ECONN|ETIMEDOUT|socket|429|RATE_LIMIT|timeout|超时/i.test(String(error && error.message))
      if (!retryable || attempt === retries) throw error
    }
    const wait = 8000 * (attempt + 1)
    console.error('[retry] ' + item.id + ' ' + (last && last.message) + ' → ' + wait + 'ms')
    await new Promise(resolve => setTimeout(resolve, wait))
  }
  throw last
}

function matchExpected(expected, findings, manualTasks) {
  const pool = expected.type === 'manual' ? manualTasks : findings
  const quotes = (expected.quotes || [expected.quote]).map(norm).filter(Boolean)
  const hits = []
  pool.forEach((item, index) => {
    const hay = norm(findingText(item) + '\n' + manualText(item))
    const own = norm(item.quote)
    const matched = quotes.some(quote => {
      if (hay.includes(quote)) return true
      // 线索原句只是标注句的片段时，要求片段足够长，避免“国家级非遗”命中
      // “国家级非遗代表性传承人”这类不同性质的线索。
      return own.length >= 2 && quote.includes(own) && own.length >= Math.ceil(quote.length * 0.6)
    })
    if (matched) hits.push(index)
  })
  return hits
}

function ruleDoc(item) {
  const analysis = ruleEngine.analyze(item.text, { scene: item.scene })
  const findings = analysis.violations.map(v => ({
    title: v.categoryName + '：' + v.matchedText,
    quote: v.matchedText,
    reason: v.reason,
    suggestion: v.suggestion,
    lawRef: v.lawRef,
    riskLevel: v.riskLevel,
    source: 'rule'
  }))
  const manualTasks = analysis.violations.filter(v => v.needManualCheck).map(v => ({
    title: '核对：' + v.matchedText,
    reason: v.reason,
    action: v.suggestion,
    reasonCode: 'RULE_' + v.entryId
  }))
  return { data: { findings, manualTasks, status: { pendingCount: manualTasks.length } } }
}

async function main() {
  const suite = JSON.parse(fs.readFileSync(casesFile, 'utf8'))
  if (validateOnly) {
    const ids = new Set()
    const stats = { total: 0, official: 0, constructed: 0, compliant: 0, expected: 0, clean: 0 }
    for (const item of suite.cases) {
      if (!item.id || ids.has(item.id)) throw new Error('缺少或重复 id: ' + item.id)
      ids.add(item.id)
      if (!['laozihao', 'feiyi', 'other'].includes(item.scene)) throw new Error(item.id + ' scene 非法')
      if (!item.text || typeof item.text !== 'string') throw new Error(item.id + ' 缺少 text')
      if (!Array.isArray(item.expected)) throw new Error(item.id + ' expected 必须是数组')
      const source = item.source || {}
      stats.total += 1
      stats[source.type] = (stats[source.type] || 0) + 1
      if (source.type === 'official' && !/^https:\/\//.test(source.url || '')) throw new Error(item.id + ' 官方案例缺少来源 URL')
      if (!item.expected.length) stats.clean += 1
      for (const exp of item.expected) {
        stats.expected += 1
        const quotes = exp.quotes || [exp.quote]
        for (const quote of quotes) {
          if (!norm(item.text).includes(norm(quote))) throw new Error(item.id + ' 标注句不在文本中: ' + quote)
        }
      }
    }
    console.log(JSON.stringify(stats, null, 2))
    return
  }
  if (estimate) {
    const chosen = only.length ? suite.cases.filter(item => only.includes(item.id)) : suite.cases
    const sample = limit > 0 ? chosen.slice(0, limit) : chosen
    const chars = sample.reduce((sum, item) => sum + String(item.text || '').length, 0)
    const inputTokens = chars + sample.length * 900
    const outputTokens = sample.length * 800
    const cny = inputTokens * 0.8 / 1e6 + outputTokens * 2.7 / 1e6
    console.log(JSON.stringify({
      cases: sample.length, totalTextChars: chars,
      assumedInputTokens: inputTokens, assumedOutputTokens: outputTokens,
      estimatedCny: Number(cny.toFixed(4)),
      note: '按方舟普通按量价：输入 0.8 元/M、输出 2.7 元/M；每例预留约 900 输入 + 800 输出 token（提示词、规则上下文、结果）。实际以账单为准。'
    }, null, 2))
    return
  }
  if (!replayDir && !baseUrl && !ruleMode) throw new Error('需要 --replay <dir>、--base-url <url> 或 --rules')
  const rows = []
  const selected = (only.length ? suite.cases.filter(item => only.includes(item.id)) : suite.cases).slice(0, limit > 0 ? limit : undefined)
  for (const item of selected) {
    let doc
    if (ruleMode) {
      doc = ruleDoc(item)
    } else if (replayDir) {
      const file = path.join(replayDir, item.id + '-run.json')
      if (!fs.existsSync(file)) { rows.push({ item, error: '缺少回放文件 ' + file }); continue }
      doc = JSON.parse(fs.readFileSync(file, 'utf8'))
    } else {
      const cached = resumeDir ? path.join(resumeDir, item.id + '.json') : ''
      if (cached && fs.existsSync(cached)) {
        doc = JSON.parse(fs.readFileSync(cached, 'utf8'))
      } else {
        try {
          doc = await runHttp(item)
          if (gapMs > 0) await new Promise(r => setTimeout(r, gapMs))
        } catch (error) { rows.push({ item, error: error.message }); continue }
      }
    }
    const { findings, manualTasks, status } = pick(doc)
    if (rawDir) {
      fs.mkdirSync(rawDir, { recursive: true })
      fs.writeFileSync(path.join(rawDir, item.id + '.json'), JSON.stringify(doc, null, 2), 'utf8')
    }
    const results = item.expected.map(expected => {
      const hits = matchExpected(expected, findings, manualTasks)
      return { expected, hits, matched: hits.length > 0 }
    })
    const expectedFindings = item.expected.filter(e => e.type !== 'manual')
    const matchedFindings = results.filter(r => r.expected.type !== 'manual' && r.matched).length
    // 精确率用“命中的唯一线索数”：一条线索对上多条标注只算 1 条正确。
    const hitFindingIndexes = new Set()
    results.forEach(r => {
      if (r.expected.type !== 'manual') r.hits.forEach(index => hitFindingIndexes.add(index))
    })
    const correctFindingCount = hitFindingIndexes.size
    rows.push({
      item, findings, manualTasks, status, results,
      detected: results.some(r => r.matched),
      expectedCount: expectedFindings.length,
      matchedCount: matchedFindings,
      findingCount: findings.length,
      correctFindingCount,
      falsePositiveCount: Math.max(0, findings.length - correctFindingCount)
    })
  }

  const valid = rows.filter(r => !r.error)
  const positiveCases = valid.filter(r => r.expectedCount > 0)
  const cleanCases = valid.filter(r => r.expectedCount === 0)
  const expectedTotal = valid.reduce((n, r) => n + r.expectedCount, 0)
  const matchedTotal = valid.reduce((n, r) => n + r.matchedCount, 0)
  const findingTotal = valid.reduce((n, r) => n + r.findingCount, 0)
  const correctTotal = valid.reduce((n, r) => n + r.correctFindingCount, 0)
  const detectedCases = positiveCases.filter(r => r.detected).length
  const cleanFlagged = cleanCases.filter(r => r.findingCount > 0).length

  const groups = new Map()
  for (const row of positiveCases) {
    const variantOf = row.item.source && row.item.source.variantOf
    const key = variantOf || row.item.id
    if (!groups.has(key)) groups.set(key, { cases: [], detected: false })
    const group = groups.get(key)
    group.cases.push(row.item.id)
    if (row.detected) group.detected = true
  }
  const positiveGroups = groups.size
  const detectedGroups = [...groups.values()].filter(g => g.detected).length
  const mergedGroups = [...groups.entries()].filter(([, g]) => g.cases.length > 1)

  const recall = expectedTotal ? matchedTotal / expectedTotal : 0
  const precision = findingTotal ? correctTotal / findingTotal : 0
  const caseDetection = positiveCases.length ? detectedCases / positiveCases.length : 0
  const groupDetection = positiveGroups ? detectedGroups / positiveGroups : 0
  const cleanFpRate = cleanCases.length ? cleanFlagged / cleanCases.length : 0

  const categories = new Map()
  for (const row of valid) {
    for (const result of row.results) {
      const key = result.expected.category || '未分类'
      if (!categories.has(key)) categories.set(key, { total: 0, matched: 0 })
      const entry = categories.get(key)
      entry.total += 1
      if (result.matched) entry.matched += 1
    }
  }

  const pct = n => (n * 100).toFixed(1) + '%'
  const lines = []
  lines.push('# 言合评测报告（' + new Date().toISOString().slice(0, 19).replace('T', ' ') + '）', '')
  lines.push('- 用例：' + selected.length + '；成功执行：' + valid.length + '；模式：' + (ruleMode ? '本地规则引擎（不调用模型）' : replayDir ? '回放 ' + displayDir(replayDir) : 'HTTP ' + baseUrl))
  lines.push('- 线索级召回率：' + matchedTotal + '/' + expectedTotal + '（' + pct(recall) + '）')
  lines.push('- 线索级精确率：' + correctTotal + '/' + findingTotal + '（' + pct(precision) + '）；误报 ' + (findingTotal - correctTotal) + ' 条')
  lines.push('- 案例级检出率：' + detectedCases + '/' + positiveCases.length + '（' + pct(caseDetection) + '）；漏检案例 ' + (positiveCases.length - detectedCases) + ' 个')
  lines.push('- 案例级检出率（按案件去重）：' + detectedGroups + '/' + positiveGroups + '（' + pct(groupDetection) + '）；同案多片段合并为 1 个案件，任一片段被检出即算检出')
  lines.push('- 合规负例误报：' + cleanFlagged + '/' + cleanCases.length + '（' + pct(cleanFpRate) + '）；负例出现任一线索即计为误报')
  lines.push('', '## 分类召回', '', '| 类别 | 命中/标注 | 召回 |', '| --- | --- | --- |')
  for (const [key, value] of [...categories.entries()].sort((a, b) => b[1].total - a[1].total)) {
    lines.push('| ' + key + ' | ' + value.matched + '/' + value.total + ' | ' + pct(value.matched / value.total) + ' |')
  }
  lines.push('', '## 逐例结果', '', '| 用例 | 标注 | 命中 | 线索数 | 误报 | 结果 |', '| --- | --- | --- | --- | --- | --- |')
  for (const row of rows) {
    if (row.error) { lines.push('| ' + row.item.id + ' | - | - | - | - | 错误：' + row.error + ' |'); continue }
    const missed = row.results.filter(r => !r.matched).map(r => r.expected.id + ' ' + r.expected.quote)
    lines.push('| ' + row.item.id + ' | ' + row.expectedCount + ' | ' + row.matchedCount + ' | ' + row.findingCount + ' | ' + row.falsePositiveCount + ' | ' + (row.matchedCount === row.expectedCount ? '全部命中' : '漏：' + missed.join('；')) + ' |')
  }
  lines.push('', '## 口径说明', '', '- 标注句与线索的“原句/标题/原因/建议/法条”做去空白与标点后的包含匹配；线索原句是标注句的子串时也计入命中。', '- 一个线索可同时匹配多条标注；精确率按“命中的唯一线索数 / 全部线索数”计，同一线索对上多条标注只算 1 条正确。', '- 本评测只覆盖文字与已标注线索，不评估图片/音频/视频识别质量，也不构成法律结论。')
  if (ruleMode) lines.push('- 本报告是本地规则引擎单独运行的结果，不含大模型；召回率是规则层地板，不代表产品最终效果。')
  if (mergedGroups.length) lines.push('- 合并的案件组：' + mergedGroups.map(([key, g]) => key + '←' + g.cases.join('/')).join('；') + '。')

  fs.writeFileSync(outFile, lines.join('\n') + '\n', 'utf8')
  const jsonFile = outFile.replace(/\.md$/, '.json')
  fs.writeFileSync(jsonFile, JSON.stringify({ recall, precision, caseDetection, groupDetection, cleanFpRate, expectedTotal, matchedTotal, findingTotal, correctTotal, positiveCases: positiveCases.length, positiveGroups, detectedGroups, cleanCases: cleanCases.length, cleanFlagged, rows: rows.map(r => ({ id: r.item.id, error: r.error || '', detected: r.detected, expected: r.expectedCount, matched: r.matchedCount, findings: r.findingCount, falsePositives: r.falsePositiveCount })) }, null, 2), 'utf8')
  console.log(lines.join('\n'))
  console.log('\nwritten: ' + outFile + ' / ' + jsonFile)
}

main().catch(error => { console.error(error.stack || error.message); process.exit(1) })



