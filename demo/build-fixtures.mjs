// 生成离线演示夹具：本地规则 + 演示模板，不调用模型。
// 运行：node demo/build-fixtures.mjs
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { createEngine } from '../src/core/rule-engine.js'

const require = createRequire(import.meta.url)
const dictionary = JSON.parse(fs.readFileSync(new URL('../src/core/dictionary.json', import.meta.url), 'utf8'))
const { buildLawContext } = require('../server/law-context.cjs')
const engine = createEngine(dictionary)

const SAMPLES = [
  {
    id: 'feiyi',
    scene: 'feiyi',
    label: '非遗剪纸',
    text: '本店剪纸为国家级非物质文化遗产，由传承人亲手制作，全市销量第一，买三送一，适合送礼和收藏。',
    rewrite: '本店剪纸为本地非遗剪纸技艺，由手艺人制作，欢迎到店选购；活动条件请以门店公示为准。',
    platforms: {
      xhs: '【演示稿】一剪一刻，都是手上的功夫。本地非遗剪纸，欢迎来店里看看。',
      douyin: '【演示稿】本地非遗剪纸，手工制作过程展示，具体活动以门店公示为准。',
      wechat: '【演示稿】本地非遗剪纸技艺介绍，欢迎到店了解；活动条件详见门店公示。'
    }
  },
  {
    id: 'laozihao',
    scene: 'laozihao',
    label: '老字号糕点',
    text: '青禾糕点，百年老字号，全国销量第一，全网最低价，限时抢购，买三送一。',
    rewrite: '青禾糕点，本地经营多年，欢迎到店选购；活动条件以门店公示为准。',
    platforms: {
      xhs: '【演示稿】青禾糕点今日出炉，欢迎到店品尝；活动条件以门店公示为准。',
      douyin: '【演示稿】青禾糕点制作过程，门店日常记录，活动以门店公示为准。',
      wechat: '【演示稿】青禾糕点门店介绍，欢迎到店选购；活动条件详见门店公示。'
    }
  },
  {
    id: 'other',
    scene: 'other',
    label: '地方农产品',
    text: '本地高山苹果，脆甜多汁，现摘现发。下单后48小时内发出，坏果包赔。',
    rewrite: '本地高山苹果，现摘现发，下单后48小时内发出，坏果包赔。',
    platforms: {
      xhs: '【演示稿】本地高山苹果，现摘现发；发货与售后规则见商品页。',
      douyin: '【演示稿】本地高山苹果采摘记录；发货与售后规则见商品页。',
      wechat: '【演示稿】本地高山苹果，现摘现发；发货与售后规则详见商品页。'
    }
  }
]

function toResult(sample) {
  const analysis = engine.analyze(sample.text, { scene: sample.scene })
  const findings = analysis.violations.map((v, i) => ({
    title: `${v.categoryName}：${v.matchedText}`,
    reason: v.reason,
    riskLevel: v.riskLevel,
    quote: v.matchedText,
    locationHint: `原文第 ${i + 1} 处`,
    suggestion: v.suggestion,
    id: 'DEMO-R' + (i + 1),
    source: 'rule',
    lawRef: v.lawRef
  }))
  const manualChecks = analysis.violations
    .filter((v) => v.needManualCheck)
    .map((v, i) => ({
      id: 'DEMO-M' + (i + 1),
      title: '核对：' + v.matchedText,
      reason: v.reason,
      action: v.suggestion,
      reasonCode: 'RULE_' + v.entryId
    }))
  const lawContext = buildLawContext(analysis.violations)
  return {
    demoMode: 'offline',
    summary: `离线演示：本地规则命中 ${findings.length} 条线索、${manualChecks.length} 项人工待办。结果由规则与演示模板生成，不调用模型。`,
    findings,
    manualChecks,
    rewrittenText: sample.rewrite,
    platforms: [
      { key: 'xhs', label: '小红书', text: sample.platforms.xhs },
      { key: 'douyin', label: '抖音', text: sample.platforms.douyin },
      { key: 'wechat', label: '微信', text: sample.platforms.wechat }
    ],
    lawContext,
    coverage: 'completed_for_declared_scope'
  }
}

const fixtures = SAMPLES.map((s) => ({ id: s.id, scene: s.scene, label: s.label, text: s.text, result: toResult(s) }))
const replay = JSON.parse(fs.readFileSync(new URL('./fixtures/c01.json', import.meta.url), 'utf8'))
fixtures.unshift(replay)
const out = '// 由 demo/build-fixtures.mjs 生成，请勿手改。\nwindow.__YANHE_DEMO_FIXTURES__ = ' + JSON.stringify(fixtures, null, 2) + '\n'
fs.writeFileSync(new URL('./fixtures.js', import.meta.url), out, 'utf8')
console.log('fixtures:', fixtures.map((f) => `${f.id}:${f.result.findings.length}线索/${f.result.manualChecks.length}待办/${((f.result.lawContext && f.result.lawContext.articles) || []).length}法条`).join('  '))
