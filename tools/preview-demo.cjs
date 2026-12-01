// 仅用于界面预览：用一个假审核结果驱动 web/ 页面，不调用模型、不花钱。
// 用法：node tools/preview-demo.cjs [port]，然后打开 http://127.0.0.1:<port>/#sample
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')

const port = Number(process.argv[2] || 8013)
const web = path.join(__dirname, '..', 'web')
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' }

const result = {
  extractedText: '本店剪纸为国家级非物质文化遗产，由传承人亲手制作，全市销量第一，买三送一。',
  summary: '已完成当前声明范围的文字检查：发现 2 条风险线索和 2 项人工待办，改写建议需逐项核验后使用。',
  findings: [
    { id: 'AI-F1', title: '“销量第一”缺少依据', reason: '排名类表述需要可核查的统计来源，否则容易被认定为虚假宣传。', riskLevel: 'high', quote: '全市销量第一', suggestion: '改为“本地经营多年”等可核验表述，或补充统计来源。', lawRef: '反不正当竞争法第九条（2025年修订）' },
    { id: 'AI-F2', title: '“国家级非遗”需对应具体项目', reason: '“国家级非物质文化遗产”应写明项目名称与公布批次，不能用作品类统称。', riskLevel: 'medium', quote: '国家级非物质文化遗产', suggestion: '补充具体项目名称，或改为“非遗剪纸技艺”。', lawRef: '非物质文化遗产法第十八条' }
  ],
  manualChecks: [
    { reasonCode: 'IDENTITY_REVIEW', title: '核对传承人身份与授权', reason: '文案声称“传承人亲手制作”，需要保留证书或授权材料。', action: '补充证明，或删除身份表述。' },
    { reasonCode: 'PRICE_REVIEW', title: '核对“买三送一”的活动条件', reason: '赠品规则需要写清适用范围、期限与是否可叠加。', action: '补全活动条件后再发布。' }
  ],
  suggestions: [],
  rewrittenText: '本店剪纸为本地非遗剪纸技艺，由手艺人制作，欢迎到店选购。',
  platforms: {
    xhs: '【小红书稿】一剪一刻，都是手上的功夫。本地非遗剪纸，欢迎来店里看看。',
    douyin: '【抖音稿】想看剪纸怎么剪出来？来店里，现场给你看。',
    wechat: ''
  },
  coverage: 'completed_for_declared_scope',
  lawContext: {
    version: '2026-12-01',
    requested: 2,
    articles: [
      { law: '反不正当竞争法', lawName: '中华人民共和国反不正当竞争法', article: '第九条', version: '2025年修订', effectiveDate: '2025-10-15', sourceUrl: 'https://paper.people.com.cn/rmrb/pad/content/202510/10/content_30108522.html', text: '经营者不得对其商品的性能、功能、质量、销售状况、用户评价、曾获荣誉等作虚假或者引人误解的商业宣传，欺骗、误导消费者。' },
      { law: '非物质文化遗产法', lawName: '中华人民共和国非物质文化遗产法', article: '第十八条', version: '现行', effectiveDate: '2011-06-01', sourceUrl: 'https://www.shaanxi.gov.cn/zfxxgk/zfgb/2011/d10q_4151/201106/t20110603_1634690.html', text: '国务院建立国家级非物质文化遗产代表性项目名录，将体现中华民族优秀传统文化，具有重大历史、文学、艺术、科学价值的非物质文化遗产项目列入名录予以保护。' }
    ]
  },
  model: 'doubao-seed-2-1-lite-260915',
  promptVersion: 'audit-v2',
  usage: { promptTokens: 1800, completionTokens: 1200, audioTokens: 0 }
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost')
  if (req.method === 'GET' && url.pathname === '/api/demo/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
    return res.end(JSON.stringify({ ok: true, enabled: true, configured: true, remainingCny: 2.99, dailyBudgetCny: 3, perIp: 3, model: 'doubao-seed-2-1-lite-260915', promptVersion: 'audit-v2' }))
  }
  if (req.method === 'POST' && url.pathname === '/api/demo/review') {
    req.resume()
    req.on('end', () => {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: true, result, demo: { remainingCny: 2.982, perIpRemaining: 2 } }))
    })
    return
  }
  const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
  if (!['index.html', 'app.js', 'style.css'].includes(name)) { res.writeHead(404); return res.end('not found') }
  const file = path.join(web, name)
  if (!fs.existsSync(file)) { res.writeHead(404); return res.end('not found') }
  let body = fs.readFileSync(file)
  if (name === 'index.html' && url.searchParams.get('debug') === '1') {
    const inject = '<script>window.addEventListener("load",function(){var card=document.querySelector(".card");var ta=document.querySelector("textarea");var pre=document.createElement("pre");pre.style.cssText="position:fixed;left:0;top:0;z-index:99;background:#fff;padding:8px;font-size:12px";pre.textContent="inner="+innerWidth+" scroll="+document.documentElement.scrollWidth+" card="+card.getBoundingClientRect().width+" ta="+ta.getBoundingClientRect().width;document.body.appendChild(pre)})</script>'
    body = Buffer.from(body.toString('utf8').replace('</body>', inject + '</body>'), 'utf8')
  }
  res.writeHead(200, {
    'Content-Type': types[path.extname(name)] || 'text/plain',
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"
  })
  res.end(body)
}).listen(port, '127.0.0.1', () => console.log('preview: http://127.0.0.1:' + port + '/#sample'))
