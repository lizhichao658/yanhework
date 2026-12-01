import { describe, it, expect } from 'vitest'
import { validateDictionary } from '../src/core/dictionary-schema.js'
import seed from '../src/core/dictionary.json'

const validEntry = {
  id: 'T-001',
  category: 'absolute_term',
  categoryName: '绝对化用语',
  riskLevel: 'high',
  patterns: ['第一'],
  matchMode: 'substring',
  needManualCheck: false,
  lawRef: '《中华人民共和国广告法》第九条第（三）项',
  reason: '绝对化用语',
  suggestion: '改为客观表述'
}

function wrap(entries) {
  return { version: '1.0.0', updated: '2026-10-20', entries }
}

describe('validateDictionary', () => {
  it('接受合法词库', () => {
    const r = validateDictionary(wrap([validEntry]))
    expect(r.ok).toBe(true)
    expect(r.errors).toEqual([])
  })

  it('项目自带的 dictionary.json 必须通过校验', () => {
    const r = validateDictionary(seed)
    expect(r.errors).toEqual([])
    expect(r.ok).toBe(true)
  })

  it('拒绝缺少 lawRef 的词条', () => {
    const e = { ...validEntry, lawRef: '' }
    const r = validateDictionary(wrap([e]))
    expect(r.ok).toBe(false)
    expect(r.errors.join()).toContain('lawRef')
  })

  it('拒绝 id 重复', () => {
    const r = validateDictionary(wrap([validEntry, { ...validEntry }]))
    expect(r.ok).toBe(false)
    expect(r.errors.join()).toContain('重复')
  })

  it('拒绝未知 category', () => {
    const r = validateDictionary(wrap([{ ...validEntry, category: 'unknown_cat' }]))
    expect(r.ok).toBe(false)
    expect(r.errors.join()).toContain('category')
  })

  it('拒绝未知 riskLevel', () => {
    const r = validateDictionary(wrap([{ ...validEntry, riskLevel: 'critical' }]))
    expect(r.ok).toBe(false)
    expect(r.errors.join()).toContain('riskLevel')
  })

  it('拒绝空的 patterns', () => {
    const r = validateDictionary(wrap([{ ...validEntry, patterns: [] }]))
    expect(r.ok).toBe(false)
    expect(r.errors.join()).toContain('patterns')
  })

  it('拒绝无法编译的正则词条', () => {
    const r = validateDictionary(wrap([{ ...validEntry, matchMode: 'regex', patterns: ['([a-z'] }]))
    expect(r.ok).toBe(false)
    expect(r.errors.join()).toContain('正则')
  })

  it('medium 风险词条必须标记 needManualCheck', () => {
    const r = validateDictionary(wrap([{ ...validEntry, riskLevel: 'medium', needManualCheck: false }]))
    expect(r.ok).toBe(false)
    expect(r.errors.join()).toContain('needManualCheck')
  })

  it('拒绝空词库', () => {
    const r = validateDictionary(wrap([]))
    expect(r.ok).toBe(false)
  })
})
