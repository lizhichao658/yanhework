import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const suite = JSON.parse(fs.readFileSync(path.join(here, '..', 'eval', 'cases.json'), 'utf8'))

const norm = value => String(value == null ? '' : value)
  .replace(/[\s\u3000]+/g, '')
  .replace(/[，。！？、；：""''（）()【】\[\]!?.,;:]/g, '')
  .toLowerCase()

describe('eval/cases.json', () => {
  it('版本与规模达到测评要求', () => {
    expect(suite.version).toBe('1.1.0')
    expect(Array.isArray(suite.cases)).toBe(true)
    expect(suite.cases.length).toBeGreaterThanOrEqual(40)
    expect(suite.cases.length).toBeLessThanOrEqual(50)
  })

  it('来源结构完整：官方案例不少于 20 条，合规负例不少于 6 条', () => {
    const byType = suite.cases.reduce((acc, item) => {
      const type = item.source && item.source.type
      acc[type] = (acc[type] || 0) + 1
      return acc
    }, {})
    expect(byType.official || 0).toBeGreaterThanOrEqual(20)
    expect(byType.constructed || 0).toBeGreaterThanOrEqual(10)
    expect(byType.compliant || 0).toBeGreaterThanOrEqual(6)
    for (const item of suite.cases) {
      if (item.source.type === 'official') expect(item.source.url).toMatch(/^https:\/\//)
    }
  })

  it('官方来源带可核对处罚信息，变体指向有效主案例', () => {
    const byId = new Map(suite.cases.map(item => [item.id, item]))
    for (const item of suite.cases) {
      if (item.source.type !== 'official') continue
      if (item.source.penalty) {
        expect(item.source.penalty).toMatch(/^罚款\d+(\.\d+)?万元$/)
        expect(item.source.decisionDate).toMatch(/^\d{4}-\d{2}$/)
        expect(item.source.authority).toBeTruthy()
      }
      if (item.source.variantOf) {
        const parent = byId.get(item.source.variantOf)
        expect(parent).toBeTruthy()
        expect(parent.source.type).toBe('official')
        expect(parent.source.title).toBe(item.source.title)
      }
    }
  })

  it('用例 id 唯一、场景合法、文本非空', () => {
    const ids = suite.cases.map(item => item.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const item of suite.cases) {
      expect(['laozihao', 'feiyi', 'other']).toContain(item.scene)
      expect(item.text.trim().length).toBeGreaterThan(5)
      expect(Array.isArray(item.expected)).toBe(true)
    }
  })

  it('每条标注句都能在输入文本中找到', () => {
    for (const item of suite.cases) {
      for (const expected of item.expected) {
        expect(expected.id).toBeTruthy()
        expect(['finding', 'manual']).toContain(expected.type)
        expect(expected.category).toBeTruthy()
        const quotes = expected.quotes || [expected.quote]
        for (const quote of quotes) {
          expect(quote).toBeTruthy()
          expect(norm(item.text)).toContain(norm(quote))
        }
      }
    }
  })

  it('合规负例不携带任何标注', () => {
    const clean = suite.cases.filter(item => item.source.type === 'compliant')
    expect(clean.length).toBeGreaterThanOrEqual(6)
    for (const item of clean) expect(item.expected).toEqual([])
  })
})
