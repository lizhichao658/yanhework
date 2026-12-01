#!/usr/bin/env node
'use strict'

// 规则库法规引用核对：
//   node tools/check-laws.cjs
// 任何一条 lawRef 未登记、引用了已改号条款、或两份词库不一致，都以非零退出。

const path = require('path')
const registry = require('../server/law-registry.cjs')
const dictionary = require('../src/core/dictionary.json')
const miniprogram = require('../miniprogram/utils/dictionary.js')

function main() {
  const errors = []
  const rows = []

  if (dictionary.version !== miniprogram.version) {
    errors.push('词库版本不一致：src=' + dictionary.version + ' miniprogram=' + miniprogram.version)
  }

  const mpEntries = new Map(miniprogram.entries.map(function (e) { return [e.id, e] }))
  for (const entry of dictionary.entries) {
    const mp = mpEntries.get(entry.id)
    if (!mp) {
      errors.push(entry.id + ' 只存在于 src 词库')
      continue
    }
    if (mp.lawRef !== entry.lawRef) {
      errors.push(entry.id + ' lawRef 两份词库不一致')
    }
    const result = registry.resolve(entry.lawRef)
    rows.push({ id: entry.id, ref: entry.lawRef, ok: result.ok, issues: result.issues })
    for (const issue of result.issues) {
      errors.push(entry.id + '：' + issue.message)
    }
  }

  const stats = registry.stats()
  console.log('法规登记表 v' + stats.version + '：' + stats.laws + ' 部法规 / ' + stats.articles + ' 条条款 / ' + stats.refs + ' 条引用')
  console.log('')
  for (const row of rows) {
    console.log((row.ok ? '  ok   ' : '  FAIL ') + row.id.padEnd(8) + row.ref)
    for (const issue of row.issues) console.log('         - ' + issue.message)
  }

  if (errors.length) {
    console.error('\n' + errors.length + ' 个问题：')
    for (const error of errors) console.error(' - ' + error)
    process.exit(1)
  }
  console.log('\n全部 lawRef 已登记，且未引用已改号条款。')
}

main()
