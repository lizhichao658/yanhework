(function () {
  'use strict'

  var SAMPLES = [
    {
      scene: 'feiyi',
      text: '本店剪纸为国家级非物质文化遗产，由传承人亲手制作，全市销量第一，买三送一，适合送礼和收藏。'
    },
    {
      scene: 'laozihao',
      text: '百年老字号，古法手作，选用顶级原料，老人小孩都爱吃，常吃有助于消化，欢迎到店品尝。'
    },
    {
      scene: 'other',
      text: '本地脐橙现摘现发，9.9 元 5 斤包邮，另有礼盒装 29.9 元；承诺甜过初恋，不甜包退，先到先得。'
    }
  ]

  var FIXTURES = window.__YANHE_DEMO_FIXTURES__ || []
  if (FIXTURES.length === 4) {
    SAMPLES = FIXTURES.map(function (f) { return { scene: f.scene, text: f.text } })
  }

  var ERROR_TEXT = {
    DEMO_RATE_LIMIT: '今天的公开演示次数已用完，请明天再试，或按 README 在本地运行完整版。',
    DEMO_BUDGET_EXHAUSTED: '今天的公开演示额度已用完，请明天再试。',
    MODEL_NOT_CONFIGURED: '公开演示暂未接入模型，请稍后再试或运行本地版。',
    AGENT_PLAN_KEY_NOT_SUPPORTED: '服务端配置了不支持的套餐 Key，请联系维护者。',
    SERVICE_BUSY: '另一份内容正在处理，请等几秒再试。',
    ORIGIN_DENIED: '当前网页来源未被允许访问演示服务。',
    INVALID_REQUEST: '文字不能为空，且不超过 1500 字。',
    BUDGET_LIMIT: '演示预算保护已触发，请明天再试。',
    MODEL_TIMEOUT: '模型响应超时，请稍后重试。',
    MODEL_RATE_LIMIT: '模型服务限流，请稍后重试。',
    MODEL_UNAVAILABLE: '模型服务暂时不可用，请稍后重试。',
    INVALID_AI_OUTPUT: '模型返回的结果未通过校验，请稍后重试。',
    SERVICE_ERROR: '检查未能完成，请稍后重试。'
  }

  var state = { scene: 'feiyi', busy: false, result: null, text: '', demoEnabled: false, platforms: [], activePlatform: '' }

  var $ = function (id) { return document.getElementById(id) }
  var textEl = $('text')
  var countEl = $('count')
  var submitEl = $('submit')
  var resultEl = $('result')
  var quotaEl = $('quota')

  function el(tag, className, text) {
    var node = document.createElement(tag)
    if (className) node.className = className
    if (text !== undefined && text !== null) node.textContent = text
    return node
  }

  function badge(text, kind) {
    return el('span', 'badge' + (kind ? ' ' + kind : ''), text)
  }

  function risky(level) {
    return level === 'high' ? 'risk-high' : level === 'medium' ? 'risk-medium' : 'risk-low'
  }

  function levelLabel(level) {
    return level === 'high' ? '高风险' : level === 'medium' ? '需核验' : '提示'
  }

  function updateCount() {
    countEl.textContent = textEl.value.length + ' / 1500'
  }

  function setBusy(busy) {
    state.busy = busy
    submitEl.disabled = busy || !state.demoEnabled
    submitEl.textContent = busy ? '检查中，通常需要 30–60 秒…' : '提交检查'
    resultEl.setAttribute('aria-busy', busy ? 'true' : 'false')
  }

  function showEmpty() {
    resultEl.replaceChildren()
    var wrap = el('div', 'empty')
    wrap.appendChild(el('div', 'empty-mark', '证'))
    wrap.appendChild(el('h2', null, '结果会显示在这里'))
    wrap.appendChild(el('p', null, '你会拿到四样东西：风险线索（引用原文）、人工待办、覆盖范围说明、可回溯的改写建议。'))
    wrap.appendChild(el('p', 'muted', '示例：提交一段非遗剪纸文案，看规则与模型的判断如何分开呈现。'))
    resultEl.appendChild(wrap)
  }

  function showLoading() {
    resultEl.replaceChildren()
    var wrap = el('div', 'loading')
    wrap.appendChild(el('div', 'spinner'))
    wrap.appendChild(el('p', null, '正在做本地规则初筛，再调用云端模型…'))
    wrap.appendChild(el('p', 'muted', '文字检查通常需要 30–60 秒；页面不会自动重试，避免重复计费。'))
    resultEl.appendChild(wrap)
  }

  function showError(code, message) {
    resultEl.replaceChildren()
    var wrap = el('div', 'error')
    wrap.appendChild(el('h2', null, '这次没有完成检查'))
    wrap.appendChild(el('p', null, ERROR_TEXT[code] || message || '检查未能完成，请稍后重试。'))
    wrap.appendChild(el('p', 'code', '错误码：' + (code || 'UNKNOWN')))
    resultEl.appendChild(wrap)
  }

  function section(title, note) {
    var head = el('div', 'section-title')
    head.appendChild(el('h3', null, title))
    if (note) head.appendChild(el('span', null, note))
    return head
  }

  function renderFinding(item) {
    var card = el('div', 'finding')
    var top = el('div', 'finding-top')
    top.appendChild(badge(levelLabel(item.riskLevel), risky(item.riskLevel)))
    top.appendChild(el('strong', null, item.title || '未命名线索'))
    if (item.lawRef) top.appendChild(badge(item.lawRef, ''))
    card.appendChild(top)
    if (item.quote) card.appendChild(el('blockquote', 'quote', '原文：' + item.quote))
    if (item.reason) card.appendChild(el('p', null, item.reason))
    if (item.suggestion) card.appendChild(el('p', 'action', '建议：' + item.suggestion))
    if (item.lawRef) card.appendChild(el('p', 'law', '规则依据：' + item.lawRef))
    return card
  }

  function renderTask(item) {
    var row = el('div', 'task')
    row.appendChild(el('span', 'dot'))
    var body = el('div')
    body.appendChild(el('div', null, item.title || item.reasonCode || '待人工核验'))
    if (item.reason) body.appendChild(el('div', 'action', item.reason))
    if (item.action) body.appendChild(el('div', 'action', '处理：' + item.action))
    row.appendChild(body)
    return row
  }

  function platformList(result) {
    var source = result && result.platforms
    if (!source) return []
    if (Array.isArray(source)) {
      return source.map(function (item) {
        return { key: item.key || item.platform || '', label: item.label || item.key || '', text: item.text || '' }
      }).filter(function (item) { return item.text })
    }
    var names = { xhs: '小红书稿', douyin: '抖音稿', wechat: '微信稿' }
    return Object.keys(names).map(function (key) {
      return { key: key, label: names[key], text: source[key] || '' }
    }).filter(function (item) { return item.text })
  }

  function renderPlatforms(result) {
    var list = platformList(result)
    state.platforms = list
    if (!list.length) return null
    var wrap = el('div')
    var platformHead = section('平台稿', '需人工核验并保留标识')
    platformHead.appendChild(badge(result.demoMode === 'replay' ? '模型回放稿' : (result.demoMode === 'offline' ? '演示稿' : 'AI 生成'), 'ai'))
    wrap.appendChild(platformHead)
    var tabs = el('div', 'platform-tabs')
    list.forEach(function (item, index) {
      var tab = el('button', 'platform-tab', item.label)
      tab.type = 'button'
      tab.addEventListener('click', function () { selectPlatform(index) })
      tabs.appendChild(tab)
    })
    wrap.appendChild(tabs)
    var body = el('div', 'platform-text')
    body.id = 'platformText'
    wrap.appendChild(body)
    state.activePlatform = list[0].key
    return wrap
  }

  function selectPlatform(index) {
    state.activePlatform = state.platforms[index].key
    var tabs = resultEl.querySelectorAll('.platform-tab')
    tabs.forEach(function (tab, i) { tab.classList.toggle('is-active', i === index) })
    var body = $('platformText')
    if (body) body.textContent = state.platforms[index].text
  }

  function renderResult(result, demo) {
    state.result = result
    resultEl.replaceChildren()

    var head = el('div', 'result-head')
    head.appendChild(el('h2', null, '检查结果'))
    head.appendChild(badge(result.demoMode === 'replay' ? '真实模型回放' : (result.demoMode === 'offline' ? '离线演示' : '已完成'), ''))
    if (result.model) head.appendChild(badge('模型：' + result.model, 'ai'))
    if (result.promptVersion) head.appendChild(badge('提示词：' + result.promptVersion, ''))
    resultEl.appendChild(head)

    if (result.summary) resultEl.appendChild(el('div', 'summary', result.summary))

    var findings = Array.isArray(result.findings) ? result.findings : []
    resultEl.appendChild(section('风险线索', findings.length + ' 条'))
    if (!findings.length) {
      resultEl.appendChild(el('p', 'muted', '模型没有给出明确风险线索。这不等于“没有问题”，仍需对照原件人工核验。'))
    } else {
      findings.forEach(function (item) { resultEl.appendChild(renderFinding(item)) })
    }

    var tasks = Array.isArray(result.manualChecks) ? result.manualChecks : []
    resultEl.appendChild(section('人工待办', tasks.length + ' 项'))
    if (!tasks.length) {
      resultEl.appendChild(el('p', 'muted', '没有额外人工待办；仍建议在发布前通读原文。'))
    } else {
      tasks.forEach(function (item) { resultEl.appendChild(renderTask(item)) })
    }

    if (result.rewrittenText) {
      var rewriteHead = section('整稿改写建议', '应用前须逐项核验')
      rewriteHead.appendChild(badge(result.demoMode === 'replay' ? '模型回放改写' : (result.demoMode === 'offline' ? '演示改写' : 'AI 生成'), 'ai'))
      resultEl.appendChild(rewriteHead)
      var rewrite = el('div', 'platform-text', result.rewrittenText)
      resultEl.appendChild(rewrite)
    }

    var platforms = renderPlatforms(result)
    if (platforms) resultEl.appendChild(platforms)

    if (result.lawContext && Array.isArray(result.lawContext.articles) && result.lawContext.articles.length) {
      resultEl.appendChild(section('参考法条', '仅辅助解释风险，不构成法律意见'))
      var lawList = el('div', 'law-list')
      result.lawContext.articles.forEach(function (article) {
        var row = el('div', 'law-item')
        row.appendChild(el('strong', null, article.lawName + ' ' + article.article))
        row.appendChild(el('span', 'law-meta', article.version + (article.effectiveDate ? ' · ' + article.effectiveDate + ' 施行' : '')))
        if (article.sourceUrl) {
          var link = document.createElement('a')
          link.className = 'law-link'
          link.href = article.sourceUrl
          link.target = '_blank'
          link.rel = 'noopener noreferrer'
          link.textContent = '查看来源'
          row.appendChild(link)
        }
        lawList.appendChild(row)
      })
      resultEl.appendChild(lawList)
    }

    if (result.coverage) {
      var coverageText = result.coverage === 'partial'
        ? '覆盖范围：部分覆盖（媒体或规则上下文不完整，需人工对照原件）。'
        : '覆盖范围：已完成当前声明范围的检查。'
      resultEl.appendChild(el('p', 'coverage', coverageText))
    }
    if (demo && typeof demo.remainingCny === 'number') {
      resultEl.appendChild(el('p', 'coverage', '本次演示后，今日剩余额度约 ¥' + demo.remainingCny.toFixed(3) + '。'))
    }

    var actions = el('div', 'actions')
    var exportBtn = el('button', 'secondary', '导出完整 JSON')
    exportBtn.type = 'button'
    exportBtn.addEventListener('click', exportResult)
    var again = el('button', 'secondary', '再检查一段')
    again.type = 'button'
    again.addEventListener('click', function () { textEl.focus(); textEl.select() })
    actions.appendChild(exportBtn)
    actions.appendChild(again)
    resultEl.appendChild(actions)

    var first = state.platforms[0]
    if (first) selectPlatform(0)
  }

  function exportResult() {
    var payload = {
      exportedAt: new Date().toISOString(),
      product: '言合 · 发布前内容自检（H5 文字体验版）',
      input: { text: state.text, scene: state.scene },
      result: state.result
    }
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    var url = URL.createObjectURL(blob)
    var link = document.createElement('a')
    link.href = url
    link.download = 'yanhe-demo-' + Date.now() + '.json'
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(function () { URL.revokeObjectURL(url) }, 1000)
  }

  function refreshQuota() {
    fetch('/api/demo/health', { credentials: 'same-origin' })
      .then(function (response) { return response.json() })
      .then(function (data) {
        state.demoEnabled = !!(data && data.enabled)
        if (!data || !data.enabled) {
          quotaEl.textContent = '公开演示未开启'
          submitEl.disabled = true
          return
        }
        quotaEl.textContent = '今日剩余额度约 ¥' + Number(data.remainingCny || 0).toFixed(2) + ' · 每 IP ' + data.perIp + ' 次'
        submitEl.disabled = false
        if (!data.configured) {
          quotaEl.textContent += ' · 模型未配置'
        }
      })
      .catch(function () {
        quotaEl.textContent = '演示服务未连接'
        submitEl.disabled = true
      })
  }

  function submit() {
    if (state.busy) return
    var text = textEl.value.trim()
    if (!text) { textEl.focus(); return }
    if (text.length > 1500) { showError('INVALID_REQUEST'); return }
    state.text = text
    setBusy(true)
    showLoading()
    fetch('/api/demo/review', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ text: text, scene: state.scene })
    })
      .then(function (response) {
        return response.json().catch(function () { return {} }).then(function (body) {
          if (!response.ok || !body.ok) {
            var error = body.error || {}
            var err = new Error(error.message || '检查失败')
            err.code = error.code || 'SERVICE_ERROR'
            throw err
          }
          return body
        })
      })
      .then(function (body) {
        renderResult(body.result, body.demo)
        refreshQuota()
      })
      .catch(function (error) {
        showError(error.code || 'SERVICE_ERROR', error.message)
      })
      .finally(function () { setBusy(false) })
  }

  textEl.addEventListener('input', updateCount)
  $('clear').addEventListener('click', function () { textEl.value = ''; updateCount(); textEl.focus(); showEmpty() })
  submitEl.addEventListener('click', submit)

  document.querySelectorAll('.scene').forEach(function (button) {
    button.addEventListener('click', function () {
      state.scene = button.getAttribute('data-scene')
      document.querySelectorAll('.scene').forEach(function (other) {
        var active = other === button
        other.classList.toggle('is-active', active)
        other.setAttribute('aria-selected', active ? 'true' : 'false')
      })
    })
  })

  function applySample(index) {
    var sample = SAMPLES[index]
    if (!sample) return
    textEl.value = sample.text
    state.scene = sample.scene
    document.querySelectorAll('.scene').forEach(function (other) {
      var active = other.getAttribute('data-scene') === sample.scene
      other.classList.toggle('is-active', active)
      other.setAttribute('aria-selected', active ? 'true' : 'false')
    })
    updateCount()
  }

  document.querySelectorAll('[data-sample]').forEach(function (button) {
    button.addEventListener('click', function () {
      applySample(Number(button.getAttribute('data-sample')))
      textEl.focus()
    })
  })

  updateCount()
  refreshQuota()
  showEmpty()

  // 演示链接：/#sample 或 /?sample=N 自动填入一条样例并提交，方便评委或截图直接看到结果。
  var sampleParam = new URLSearchParams(window.location.search).get('sample')
  if (sampleParam !== null && /^\d+$/.test(sampleParam)) {
    applySample(Number(sampleParam))
    setTimeout(submit, 300)
  } else if (window.location.hash === '#sample') {
    applySample(0)
    setTimeout(submit, 300)
  }
})()


