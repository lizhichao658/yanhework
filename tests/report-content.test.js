import { describe, it, expect } from 'vitest'
import workflow from '../miniprogram/utils/review-workflow.js'
import content from '../miniprogram/utils/report-content.js'

const { buildSummary } = content
const clean = { ok: true, violations: [] }
const ai = (extra = {}) => ({ model: 'test-lite', coverage: 'completed_for_declared_scope', findings: [], manualChecks: [], suggestions: [], ...extra })
const create = (extra = {}) => workflow.createSession({ text: '手作糕点，欢迎品尝。', scene: 'laozihao', analysis: clean, ...extra })
const risk = { title: '数据主张需核验', reason: '缺少统计依据', riskLevel: 'high', quote: '全国第一', suggestion: '补充依据或修改', location: { start: 0, end: 4 } }

describe('concise human-readable report content', () => {
  it('provides Word paragraphs and matching plain text without Markdown markers', () => {
    const report = buildSummary(create())
    expect(report.title).toBe('言合内容审核报告')
    expect(report.paragraphs.some(item => item.style === 'Heading1' && item.text === '当前稿')).toBe(true)
    expect(report.text).toBe([report.title, ...report.paragraphs.map(item => item.text)].join('\n\n') + '\n')
    expect(report.text).not.toMatch(/^#{1,6} /m)
    expect(report.text).toContain('素材：文字；场景：老字号')
    expect(new Date(report.createdAt).getTime()).not.toBeNaN()
  })

  it('keeps the whole current draft once, omits a duplicated original and does not truncate long text', () => {
    const text = '当前稿全文开头' + '不应截断的句子。'.repeat(3000) + '全文结束'
    const session = create({ text: '已废弃的原文' })
    session.draftText = text
    const report = buildSummary(session)
    expect(report.paragraphs.filter(item => item.text === text)).toHaveLength(1)
    expect(report.text).not.toContain('已废弃的原文')
    expect(report.text).toContain('全文结束')
    expect(buildSummary(create({ text })).paragraphs.filter(item => item.text === text)).toHaveLength(1)
  })

  it('combines each current risk and its task instead of duplicating the reason and suggestion', () => {
    const session = workflow.attachProvider(create({ text: '全国第一' }), ai({ findings: [risk] }))
    const task = session.manualTasks.find(item => item.findingId)
    const resolved = workflow.decideTask(session, task.id, { decision: 'no_issue_found', reviewer: '核验人甲', note: '已核对统计原件及适用范围。' })
    const report = buildSummary(resolved)
    expect(report.text.match(/数据主张需核验/g)).toHaveLength(1)
    expect(report.text.match(/缺少统计依据/g)).toHaveLength(1)
    expect(report.text.match(/补充依据或修改/g)).toHaveLength(1)
    expect(report.text).toContain('高风险')
    expect(report.text).toContain('已核验／核验后未发现问题')
    expect(report.text).toContain('核验人：核验人甲')
    expect(report.text).toContain('统计原件')
    expect(report.text).toContain('正文位置 0—4')
    expect(report.text).not.toContain('AI_FINDING')
  })

  it('retains every pending task whose finding has become stale', () => {
    let session = workflow.attachProvider(create(), ai({ findings: [risk] }))
    session = workflow.editDraft(session, '修改后的稿件')
    session = workflow.decideTask(session, session.manualTasks.find(item => item.findingId).id, { decision: 'evidence_required', reviewer: '甲', note: '仍缺少统计报告。' })
    const report = buildSummary(session)
    expect(report.text).toContain('当前风险线索 0 项')
    expect(report.text).toContain('数据主张需核验')
    expect(report.text).toContain('待核验／仍需补充依据')
    expect(report.text).toContain('仍缺少统计报告')
    for (const task of session.manualTasks.filter(item => item.status === 'pending')) expect(report.text).toContain(task.title)
  })

  it('omits superseded and cancelled tasks and stale findings', () => {
    const session = create()
    session.manualTasks.push({ id: 'cancel', title: '取消任务不应展示', status: 'superseded' }, { id: 'cancel2', title: '已取消项不应展示', status: 'cancelled' })
    session.findings.push({ ...risk, title: '过期风险不应展示', stale: true }, { ...risk, title: '已取消风险不应展示', status: 'superseded' })
    const report = buildSummary(session)
    expect(report.text).not.toContain('不应展示')
    expect(report.text).toContain('待核验 1 项')
  })

  it('distinguishes AI not run, failure and obsolete results, including stale false from restored data', () => {
    expect(buildSummary(create()).text).toContain('AI 尚未运行')
    const failed = workflow.providerFailure(create(), 'NETWORK_ERROR', '网络不可达')
    expect(buildSummary(failed).text).toContain('AI 审查失败')
    const old = workflow.attachProvider(create(), ai({ findings: [risk], summary: '历史摘要不该成为当前结论' }))
    old.revision += 1
    expect(buildSummary(old).text).toContain('AI 结果属于旧版本')
    expect(buildSummary(old).text).not.toContain('历史摘要不该成为当前结论')
    expect(buildSummary(old).text).toContain('当前风险线索 0 项')
    const failedAfterEdit = workflow.providerFailure(workflow.editDraft(old, '最新文稿'), 'NETWORK_ERROR', '网络不可达')
    expect(buildSummary(failedAfterEdit).text).toContain('AI 审查失败')
    expect(buildSummary(failedAfterEdit).text).toContain('AI 结果属于旧版本')
  })

  it('uses the already committed current draft and keeps its recheck and media warnings', () => {
    const session = workflow.editDraft(workflow.attachProvider(create({ asset: { type: 'image' } }), ai()), '尚未失焦但已经由页面提交的新稿')
    const report = buildSummary(session)
    expect(report.text).toContain('尚未失焦但已经由页面提交的新稿')
    expect(report.text).toContain('当前文字或平台稿尚未完成规则复检')
    expect(report.text).toContain('修改文字稿不会改变原图片')
    expect(report.text).toContain('部分覆盖')
  })

  it('summarizes suggestions and platforms without repeating generated drafts or technical state', () => {
    let session = workflow.attachProvider(create(), ai({
      platforms: { xhs: '小红书的全文不应展示', douyin: '抖音的全文不应展示', wechat: '' },
      suggestions: [{ original: '手作', replacement: '手工', reason: '测试建议不应展开' }]
    }))
    session.suggestions.push({ status: 'applied', decision: 'edit' }, { status: 'applied', decision: 'accept' }, { status: 'rejected', decision: 'reject' })
    session = workflow.recheckSession(session, clean, { xhs: clean })
    const report = buildSummary(session)
    expect(report.text).toContain('已生成的平台：小红书、抖音')
    expect(report.text).toContain('小红书稿：已完成当前版本规则复检')
    expect(report.text).toContain('抖音稿：待完成当前版本规则复检')
    expect(report.text).toContain('采纳 1 项；编辑后采纳 1 项；否决 1 项；待处理 1 项')
    expect(report.text).not.toContain('全文不应展示')
    expect(report.text).not.toContain('测试建议不应展开')
    expect(report.text).not.toContain('textHash')
  })

  it('includes all risks and pending tasks without a fixed count cutoff', () => {
    const session = workflow.attachProvider(create(), ai({ findings: Array.from({ length: 60 }, (_, i) => ({ ...risk, id: String(i), title: '风险线索第' + i + '项' })) }))
    const report = buildSummary(session)
    for (let i = 0; i < 60; i++) expect(report.text).toContain('风险线索第' + i + '项')
    expect(report.text).toContain('待核验 60 项')
  })

  it('never serializes media encodings, paths, unknown location fields, raw events or reason codes', () => {
    const session = create({ asset: { type: 'video', path: 'C:\\secret\\movie.mp4', data: 'data:video/mp4;base64,QUJD', base64: 'SECRETBASE64' } })
    session.events.push({ detail: { secretEvent: 'EVENT_SECRET', path: 'C:\\another' } })
    session.coverageDetails = { data: 'COVERAGE_SECRET', base64: 'MORE_SECRET' }
    session.manualTasks[0].location = { path: 'wxfile://secret', unknown: 'LOCATION_SECRET' }
    const report = buildSummary(session)
    expect(report.text).not.toMatch(/SECRET|data:video|C:\\secret|wxfile|reasonCode|AI_NOT_RUN/)
    expect(report.text).toContain('完整 JSON')
  })

  it('reports resolved evidence and reviewer without claiming compliance', () => {
    const session = create()
    const resolved = workflow.confirmSession(workflow.decideTask(session, session.manualTasks[0].id, { decision: 'no_issue_found', note: '已逐句对照原始凭证，确认本次范围。', reviewer: '核验人乙' }))
    const report = buildSummary(resolved)
    expect(report.text).toContain('已完成人工确认')
    expect(report.text).toContain('待核验 0 项')
    expect(report.text).toContain('原始凭证')
    expect(report.text).toContain('核验人乙')
    expect(report.text).toContain('不代表内容合规')
    expect(report.text).not.toContain('已合规')
  })

  it('marks AI generated suggestions and platform drafts for AIGC disclosure', () => {
    const session = workflow.attachProvider(create(), ai({
      platforms: { xhs: '平台稿', douyin: '', wechat: '' },
      suggestions: [{ original: '手工', replacement: '手作', reason: '测试建议' }]
    }))
    const report = buildSummary(session)
    expect(report.text).toContain('AI 生成内容标识')
    expect(report.text).toContain('模型：test-lite')
    expect(report.text).toContain('【AI 生成】小红书稿')
    expect(report.text).toContain('AI 生成建议 1 项')
  })

  it('does not mark a session that never completed an AI review', () => {
    const report = buildSummary(create())
    expect(report.text).not.toContain('AI 生成内容标识')
    expect(report.text).not.toContain('【AI 生成】')
  })

  it('does not mutate the session', () => {
    const session = workflow.attachProvider(create(), ai({ findings: [risk], platforms: { xhs: '平台稿' } }))
    const before = JSON.stringify(session)
    buildSummary(session)
    expect(JSON.stringify(session)).toBe(before)
  })
})
