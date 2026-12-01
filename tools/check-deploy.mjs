#!/usr/bin/env node
// 部署后自检：检查页面、健康接口、演示审核接口与安全头。
// 用法：node tools/check-deploy.mjs https://<服务名>.onrender.com [--skip-review]
// 本地演练：先 node tools/preview-demo.cjs 8013，再 node tools/check-deploy.mjs http://127.0.0.1:8013
const args = process.argv.slice(2)
const base = (args.find((a) => !a.startsWith('--')) || '').replace(/\/+$/, '')
const skipReview = args.includes('--skip-review')
const staticOnly = args.includes('--static')
const timeoutMs = Number((args.find((a) => a.startsWith('--timeout=')) || '').split('=')[1] || 60000)

if (!base) {
  console.error('用法：node tools/check-deploy.mjs https://<服务名>.onrender.com [--skip-review] [--static] [--timeout=60000]')
  process.exit(2)
}

const results = []
function record(ok, name, detail) {
  results.push({ ok, name, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  —  ' + detail : ''}`)
}

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

async function main() {
  console.log('目标：' + base)

  let page
  try {
    const response = await fetchWithTimeout(base + '/')
    const text = await response.text()
    const csp = response.headers.get('content-security-policy') || ''
    record(response.ok && text.includes('言合') && (text.includes('提交检查') || text.includes('离线评审演示')), '首页可访问', `HTTP ${response.status}，${text.length} 字节`)
    if (staticOnly) {
      console.log('SKIP  CSP 响应头（--static，GitHub Pages 不支持自定义头）')
    } else {
      record(/default-src/.test(csp), 'CSP 响应头', csp ? csp.slice(0, 60) + '…' : '缺失')
    }
    page = { status: response.status, csp }
  } catch (error) {
    record(false, '首页可访问', error.message)
  }

  if (staticOnly) {
    for (const [name, p, marker] of [['离线演示', '/demo/', '离线评审演示'], ['评测报告', '/eval/', '50 例标注集']]) {
      try {
        const response = await fetchWithTimeout(base + p)
        const text = await response.text()
        record(response.ok && text.includes(marker), name, `HTTP ${response.status}，${text.length} 字节`)
      } catch (error) {
        record(false, name, error.message)
      }
    }
    console.log('SKIP  健康接口 / 演示审核（--static，静态站点不含接口）')
    const failedStatic = results.filter((r) => !r.ok)
    console.log('\n' + (failedStatic.length ? `结果：${failedStatic.length} 项未通过` : '结果：全部通过'))
    process.exit(failedStatic.length ? 1 : 0)
  }

  try {
    const response = await fetchWithTimeout(base + '/api/demo/health')
    const body = await response.json()
    record(response.ok && body.ok === true, '健康接口', `HTTP ${response.status}`)
    record(body.enabled === true, '公开演示已开启', `enabled=${body.enabled}`)
    record(Number(body.perIp) >= 1 && Number(body.dailyBudgetCny) >= 0, '额度配置', `每日 ¥${body.dailyBudgetCny}，每 IP ${body.perIp} 次`)
    if (body.configured === false) {
      console.log('WARN  模型未配置：/api/demo/review 会返回 503 MODEL_NOT_CONFIGURED；请在平台环境变量中填写 ARK_API_KEY。')
    }
  } catch (error) {
    record(false, '健康接口', error.message)
  }

  if (skipReview) {
    console.log('SKIP  演示审核（--skip-review）')
  } else {
    const started = Date.now()
    try {
      const response = await fetchWithTimeout(base + '/api/demo/review', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: '本店剪纸为国家级非物质文化遗产，由传承人亲手制作，全市销量第一。', scene: 'feiyi' })
      })
      const body = await response.json().catch(() => ({}))
      const elapsed = ((Date.now() - started) / 1000).toFixed(1)
      if (response.status === 503 || (body.error && body.error.code === 'MODEL_NOT_CONFIGURED')) {
        record(false, '演示审核接口', '模型未配置（503 MODEL_NOT_CONFIGURED）')
      } else if (!response.ok || !body.ok) {
        record(false, '演示审核接口', `HTTP ${response.status} ${body.error ? body.error.code : ''}`)
      } else {
        const result = body.result || {}
        record(Array.isArray(result.findings) && result.findings.length > 0, '演示审核返回线索', `${result.findings ? result.findings.length : 0} 条，${elapsed}s`)
        record(result.coverage === 'completed_for_declared_scope' || result.coverage === 'partial', '覆盖范围字段', String(result.coverage))
        record(!result.model || /doubao/i.test(result.model), '模型标识', String(result.model || '未返回'))
      }
    } catch (error) {
      record(false, '演示审核接口', error.message)
    }
  }

  const failed = results.filter((r) => !r.ok)
  console.log('\n' + (failed.length ? `结果：${failed.length} 项未通过` : '结果：全部通过'))
  process.exit(failed.length ? 1 : 0)
}

main().catch((error) => { console.error(error); process.exit(1) })
