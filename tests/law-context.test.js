import { describe, it, expect } from 'vitest'
import { buildLawContext, MAX_ARTICLES, MAX_ARTICLE_CHARS } from '../server/law-context.cjs'
import ark from '../server/ark.cjs'

const config = {
  models: { text: 'test-text', image: 'test-image', audio: 'test-audio', video: 'test-video' },
  promptVersion: 'audit-v2', fps: 1
}

const hit = (ref) => ({ violationId: ref, matchedText: '测试命中', reason: '按规则提示', lawRef: ref })

describe('法条检索上下文', () => {
  it('没有规则命中时返回 null', () => {
    expect(buildLawContext([])).toBeNull()
    expect(buildLawContext(null)).toBeNull()
  })

  it('按命中顺序去重，并把精确条文裁剪到上限', () => {
    const context = buildLawContext([
      hit('《中华人民共和国广告法》第九条第（三）项'),
      hit('《中华人民共和国广告法》第九条第（三）项'),
      hit('《中华人民共和国反不正当竞争法》第九条（2025年修订）')
    ])
    expect(context).toBeTruthy()
    expect(context.requested).toBe(2)
    expect(context.articles).toHaveLength(2)
    expect(context.articles[0].law).toBe('广告法')
    expect(context.articles[0].text.length).toBeLessThanOrEqual(MAX_ARTICLE_CHARS)
    expect(context.articles[1].law).toBe('反不正当竞争法')
    expect(context.articles[1].version).toBe('2025年修订')
    for (const article of context.articles) {
      expect(article.sourceUrl).toMatch(/^https:\/\//)
      expect(article.effectiveDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
  })

  it('最多保留四条不同条款', () => {
    const context = buildLawContext([
      hit('《中华人民共和国广告法》第九条第（三）项'),
      hit('《中华人民共和国广告法》第四条'),
      hit('《中华人民共和国广告法》第十七条'),
      hit('《中华人民共和国反不正当竞争法》第九条（2025年修订）'),
      hit('《中华人民共和国非物质文化遗产法》第十八条'),
      hit('《规范促销行为暂行规定》第二十一条')
    ])
    expect(context.articles).toHaveLength(MAX_ARTICLES)
    expect(context.truncated).toBe(true)
  })

  it('跳过无法解析或已改号的引用，不猜测条文', () => {
    const context = buildLawContext([
      hit('《中华人民共和国反不正当竞争法》第八条'),
      hit('《不存在法》第一条'),
      hit('《中华人民共和国广告法》第十七条')
    ])
    expect(context.articles).toHaveLength(1)
    expect(context.articles[0].article).toBe('第十七条')
  })

  it('请求体把法条原文与“不得扩展”约束一起发送', () => {
    const lawContext = buildLawContext([hit('《中华人民共和国广告法》第九条第（三）项')])
    const request = ark.buildRequest({ text: '本店为全国第一', scene: 'laozihao', analysis: { violations: [hit('《中华人民共和国广告法》第九条第（三）项')] }, lawContext }, config)
    const payload = JSON.parse(request.messages[1].content[0].text.split('\n').slice(1).join('\n'))
    expect(payload.lawArticles).toHaveLength(1)
    expect(payload.lawArticles[0].text).toContain('国家级')
    expect(payload.lawInstruction).toContain('只能据此解释风险')
    expect(payload.lawInstruction).toContain('不得改写')
  })

  it('没有法条上下文时不发送法条字段内容', () => {
    const request = ark.buildRequest({ text: '普通介绍', scene: 'feiyi', analysis: { violations: [] } }, config)
    const payload = JSON.parse(request.messages[1].content[0].text.split('\n').slice(1).join('\n'))
    expect(payload.lawArticles).toEqual([])
    expect(payload.lawInstruction).toBeNull()
  })

  it('规范化结果保留参考法条，供界面与导出核对', () => {
    const lawContext = buildLawContext([hit('《中华人民共和国反不正当竞争法》第九条（2025年修订）')])
    const raw = {
      extractedText: '', summary: '已分析所提供内容。', findings: [], manualChecks: [], suggestions: [],
      rewrittenText: '', platforms: { xhs: '', douyin: '', wechat: '' }
    }
    const result = ark.normalizeResult(raw, { text: '全市销量第一', scene: 'laozihao', analysis: { violations: [] }, lawContext }, config)
    expect(result.lawContext.requested).toBe(1)
    expect(result.lawContext.articles[0].law).toBe('反不正当竞争法')
    expect(result.lawContext.articles[0].sourceUrl).toMatch(/^https:\/\//)
  })
})
