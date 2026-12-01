import { describe, it, expect } from 'vitest'
import { createRequire } from 'node:module'
import dictionary from '../src/core/dictionary.json'
import miniprogram from '../miniprogram/utils/dictionary.js'

const require = createRequire(import.meta.url)
const registry = require('../server/law-registry.cjs')

describe('法规引用登记表', () => {
  it('登记表覆盖全部词库 lawRef，且没有引用已改号条款', () => {
    const failures = []
    for (const entry of dictionary.entries) {
      const result = registry.resolve(entry.lawRef)
      if (!result.ok) failures.push(entry.id + ': ' + result.issues.map((i) => i.message).join('；'))
    }
    expect(failures).toEqual([])
  })

  it('所有已登记引用都能解析到法规、条款与正文或要点', () => {
    const failures = []
    for (const ref of Object.keys(registry.DATA.refs)) {
      const result = registry.resolve(ref)
      if (!result.ok) {
        failures.push(ref + ': ' + result.issues.map((i) => i.message).join('；'))
        continue
      }
      for (const part of result.parts) {
        if (!part.article.text || part.article.text.trim().length < 8) failures.push(ref + ' 条款正文过短')
        if (!part.law.effectiveDate && part.law.version !== '现行') failures.push(ref + ' 缺少生效日期')
      }
    }
    expect(failures).toEqual([])
  })

  it('每一条精确摘录的条文都带有来源法规与生效日期', () => {
    const exact = registry.DATA.articles.filter((a) => a.textType === 'exact')
    expect(exact.length).toBeGreaterThanOrEqual(10)
    for (const article of exact) {
      expect(article.text.length).toBeGreaterThan(20)
      const law = registry.getLaw(article.lawId)
      expect(law).toBeTruthy()
      expect(law.sourceUrl).toMatch(/^https:\/\//)
      expect(law.version.length).toBeGreaterThan(0)
    }
  })

  it('反不正当竞争法第八条的旧引用会被判定为已改号', () => {
    const result = registry.resolve('《中华人民共和国反不正当竞争法》第八条')
    expect(result.ok).toBe(false)
    expect(result.deprecated).toBe(true)
    expect(result.issues[0].message).toContain('第九条')
  })

  it('DAT-001 引用 2025 年修订后的反不正当竞争法第九条', () => {
    const entry = dictionary.entries.find((e) => e.id === 'DAT-001')
    expect(entry.lawRef).toBe('《中华人民共和国反不正当竞争法》第九条（2025年修订）')
    const result = registry.resolve(entry.lawRef)
    expect(result.ok).toBe(true)
    expect(result.parts[0].law.version).toBe('2025年修订')
    expect(result.parts[0].law.effectiveDate).toBe('2025-10-15')
    expect(result.parts[0].article.text).toContain('虚假或者引人误解的商业宣传')
  })

  it('HER-002 只引用非遗法第十八条，不再引用第十三条', () => {
    const entry = dictionary.entries.find((e) => e.id === 'HER-002')
    expect(entry.lawRef).toBe('《中华人民共和国非物质文化遗产法》第十八条')
    expect(entry.lawRef).not.toContain('第十三条')
    const result = registry.resolve(entry.lawRef)
    expect(result.ok).toBe(true)
    expect(result.parts[0].article.text).toContain('国家级非物质文化遗产代表性项目名录')
  })

  it('PRI-001 的“原价”基准改引规范促销行为暂行规定第二十一条', () => {
    const entry = dictionary.entries.find((e) => e.id === 'PRI-001')
    expect(entry.lawRef).toBe('《规范促销行为暂行规定》第二十一条')
    const result = registry.resolve(entry.lawRef)
    expect(result.ok).toBe(true)
    expect(result.parts[0].article.text).toContain('前七日内最低成交价格')
  })

  it('两份词库的版本与 lawRef 完全一致', () => {
    expect(miniprogram.version).toBe(dictionary.version)
    const mp = new Map(miniprogram.entries.map((e) => [e.id, e.lawRef]))
    for (const entry of dictionary.entries) {
      expect(mp.get(entry.id)).toBe(entry.lawRef)
    }
  })
})
