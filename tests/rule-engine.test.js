import { describe, it, expect } from 'vitest'
import { createEngine } from '../src/core/rule-engine.js'

const dict = {
  version: '9.9.9',
  updated: '2026-10-20',
  entries: [
    {
      id: 'A-1', category: 'absolute_term', categoryName: '绝对化用语', riskLevel: 'high',
      patterns: ['最正宗', '第一'], matchMode: 'substring', needManualCheck: false,
      lawRef: 'ref-a', reason: 'r', suggestion: 's'
    },
    {
      id: 'A-2', category: 'absolute_term', categoryName: '绝对化用语', riskLevel: 'high',
      patterns: ['最正宗的传统工艺'], matchMode: 'substring', needManualCheck: false,
      lawRef: 'ref-b', reason: 'r', suggestion: 's'
    },
    {
      id: 'B-1', category: 'data_claim', categoryName: '无从证实的数据', riskLevel: 'medium',
      patterns: ['销量第一'], matchMode: 'substring', needManualCheck: true,
      lawRef: 'ref-c', reason: 'r', suggestion: 's'
    },
    {
      id: 'C-1', category: 'price_claim', categoryName: '价格误导', riskLevel: 'low',
      patterns: ['^\\d+元包邮$'], matchMode: 'regex', needManualCheck: false,
      lawRef: 'ref-d', reason: 'r', suggestion: 's'
    },
    {
      id: 'D-1', category: 'heritage_claim', categoryName: '历史与资质表述', riskLevel: 'medium',
      patterns: ['非遗'], matchMode: 'substring', needManualCheck: true,
      lawRef: 'ref-e', reason: 'r', suggestion: 's', scenes: ['feiyi']
    }
  ]
}

const engine = createEngine(dict)

describe('createEngine.analyze', () => {
  it('版本号取自词库', () => {
    expect(engine.version).toBe('9.9.9')
  })

  it('返回空结果而不抛错（空输入）', () => {
    const r = engine.analyze('')
    expect(r.ok).toBe(true)
    expect(r.violations).toEqual([])
    expect(r.summary.total).toBe(0)
  })

  it('命中子串并可定位位置', () => {
    const r = engine.analyze('这是最正宗的阿胶')
    const hit = r.violations.find((v) => v.entryId === 'A-1')
    expect(hit).toBeTruthy()
    expect(hit.matchedText).toBe('最正宗')
    expect(hit.start).toBe(2)
    expect(hit.end).toBe(5)
    expect(hit.violationId).toBe('A-1@2-5')
  })

  it('同一词条重复命中时生成不同的 violationId', () => {
    const r = engine.analyze('最正宗，最正宗')
    const ids = r.violations.filter((v) => v.entryId === 'A-1').map((v) => v.violationId)
    expect(ids).toEqual(['A-1@0-3', 'A-1@4-7'])
  })

  it('重叠命中只保留最长的一条', () => {
    const r = engine.analyze('最正宗的传统工艺')
    const ids = r.violations.map((v) => v.entryId)
    expect(ids).toContain('A-2')
    expect(ids).not.toContain('A-1')
  })

  it('同位置同长度时保留风险更高者', () => {
    const d2 = {
      version: '1', updated: 'd',
      entries: [
        { id: 'L-1', category: 'price_claim', categoryName: '价格误导', riskLevel: 'low', patterns: ['老字号'], matchMode: 'substring', needManualCheck: false, lawRef: 'x', reason: 'r', suggestion: 's' },
        { id: 'H-1', category: 'heritage_claim', categoryName: '历史与资质表述', riskLevel: 'high', patterns: ['老字号'], matchMode: 'substring', needManualCheck: false, lawRef: 'x', reason: 'r', suggestion: 's' }
      ]
    }
    const r2 = createEngine(d2).analyze('老字号')
    expect(r2.violations).toHaveLength(1)
    expect(r2.violations[0].entryId).toBe('H-1')
  })

  it('结果按出现位置升序', () => {
    const r = engine.analyze('最正宗，而且销量第一')
    const starts = r.violations.map((v) => v.start)
    expect([...starts].sort((a, b) => a - b)).toEqual(starts)
  })

  it('支持 regex 词条', () => {
    const r = engine.analyze('99元包邮')
    expect(r.violations.map((v) => v.entryId)).toContain('C-1')
  })

  it('scenes 限定的词条只在对应场景生效', () => {
    expect(engine.analyze('非遗', { scene: 'laozihao' }).violations).toHaveLength(0)
    expect(engine.analyze('非遗', { scene: 'feiyi' }).violations).toHaveLength(1)
    expect(engine.analyze('非遗').violations).toHaveLength(0)
  })

  it('summary 统计正确', () => {
    const r = engine.analyze('最正宗，销量第一')
    expect(r.summary.total).toBe(2)
    expect(r.summary.high).toBe(1)
    expect(r.summary.medium).toBe(1)
    expect(r.summary.low).toBe(0)
  })

  it('透传 lawRef 与 needManualCheck', () => {
    const r = engine.analyze('销量第一')
    expect(r.violations[0].lawRef).toBe('ref-c')
    expect(r.violations[0].needManualCheck).toBe(true)
  })

  it('短词高风险命中仍强制需要人工确认', () => {
    const r = engine.analyze('第一')
    const hit = r.violations.find((v) => v.entryId === 'A-1')
    expect(hit).toBeTruthy()
    expect(hit.riskLevel).toBe('high')
    expect(hit.needManualCheck).toBe(true)
  })

  it('词库结构非法时抛错，不静默放行', () => {
    expect(() => createEngine({ version: '1', updated: 'd', entries: [] })).toThrow()
  })

  it('使用自带真实词库也能工作', async () => {
    const real = (await import('../src/core/dictionary.json')).default
    const re = createEngine(real).analyze('宏济堂阿胶，全国销量第一，最正宗的传统工艺')
    expect(re.violations.length).toBeGreaterThanOrEqual(2)
  })
})

describe('输入边界', () => {
  it('超长输入的判定由调用方处理，引擎本身不截断', () => {
    const long = '文案'.repeat(2000)
    const r = engine.analyze(long)
    expect(r.ok).toBe(true)
    expect(r.dictionaryVersion).toBe('9.9.9')
  })

  it('非字符串输入不抛错', () => {
    expect(engine.analyze(undefined).violations).toEqual([])
    expect(engine.analyze(null).violations).toEqual([])
  })

  it('MAX_INPUT_LENGTH 为 3000', async () => {
    const mod = await import('../src/core/rule-engine.js')
    expect(mod.MAX_INPUT_LENGTH).toBe(3000)
  })
})
