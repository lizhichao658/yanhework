import { describe, it, expect } from 'vitest'
import { detectMarketing, createEngine } from '../src/core/rule-engine.js'
import dict from '../src/core/dictionary.json'

describe('detectMarketing', () => {
  it('空文本不是营销文本', () => {
    expect(detectMarketing('', [])).toBe(false)
  })

  it('命中违规词即判为营销文本', () => {
    expect(detectMarketing('随便一段话', [{ entryId: 'x' }])).toBe(true)
  })

  it('含价格信号判为营销文本', () => {
    expect(detectMarketing('本品 199 元，欢迎选购', [])).toBe(true)
  })

  it('含促销信号的判为营销文本', () => {
    expect(detectMarketing('新品上市，限时活动', [])).toBe(true)
  })

  it('纯说明性文字判为非营销文本', () => {
    expect(detectMarketing('今天天气不错，我去图书馆看了一会儿书。', [])).toBe(false)
  })
})

describe('analyze 与营销性的联动', () => {
  const engine = createEngine(dict)

  it('分析结果自带 isMarketingContent 字段', () => {
    const r = engine.analyze('宏济堂阿胶，全国销量第一')
    expect(r.isMarketingContent).toBe(true)
  })

  it('无违规且无营销信号的文本判为非营销', () => {
    const r = engine.analyze('这是一段与商业无关的说明文字。')
    expect(r.violations).toHaveLength(0)
    expect(r.isMarketingContent).toBe(false)
  })
})
