import { describe, it, expect } from 'vitest'
import { buildSegments } from '../src/core/highlight.js'

const v = (start, end, riskLevel, violationId) => ({ start, end, riskLevel, violationId })

describe('buildSegments', () => {
  it('无违规时只有一段纯文本', () => {
    const s = buildSegments('hello world', [])
    expect(s).toEqual([{ text: 'hello world', riskLevel: null, violationId: null }])
  })

  it('空文本返回空数组', () => {
    expect(buildSegments('', [])).toEqual([])
  })

  it('单处命中切成三段', () => {
    const s = buildSegments('ab最正宗cd', [v(2, 5, 'high', 'A-1@2-5')])
    expect(s.map((x) => x.text)).toEqual(['ab', '最正宗', 'cd'])
    expect(s[1].riskLevel).toBe('high')
    expect(s[1].violationId).toBe('A-1@2-5')
  })

  it('多处命中都保留', () => {
    const s = buildSegments('第一和第一', [v(0, 2, 'high', 'A@0-2'), v(3, 5, 'high', 'A@3-5')])
    expect(s.filter((x) => x.riskLevel).length).toBe(2)
  })

  it('segment 拼接后等于原文', () => {
    const text = '百年老字号，全国销量第一，最正宗的传统工艺'
    const s = buildSegments(text, [v(0, 5, 'medium', 'H-1@0-5'), v(6, 11, 'high', 'D-1@6-11'), v(12, 15, 'high', 'A-2@12-15')])
    expect(s.map((x) => x.text).join('')).toBe(text)
  })

  it('未排序的违规输入也能正确处理', () => {
    const text = 'ab最正宗cd销量第一'
    const s = buildSegments(text, [v(9, 13, 'high', 'D-1@9-13'), v(2, 5, 'high', 'A-2@2-5')])
    expect(s.map((x) => x.text).join('')).toBe(text)
    expect(s.filter((x) => x.riskLevel).length).toBe(2)
  })

  it('忽略越界区间而不崩溃', () => {
    const s = buildSegments('abc', [v(1, 99, 'high', 'X@1-3')])
    expect(s.map((x) => x.text).join('')).toBe('abc')
  })
})
