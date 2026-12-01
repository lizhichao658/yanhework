const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')

// Prices checked against Ark's ordinary online Lite 2.1 pricing on 2026-10-23.
const PRICES = { input: 0.8, audio: 12, output: 2.7 }

function estimateUsage(usage) {
  const input = usage && usage.promptTokens
  const output = usage && usage.completionTokens
  const audio = usage && usage.audioTokens
  if (![input, output, audio].every((value) => typeof value === 'number' && Number.isFinite(value)) || input < 0 || output < 0 || audio < 0 || audio > input || input + output === 0) return null
  return ((input - audio) * PRICES.input + audio * PRICES.audio + output * PRICES.output) / 1000000
}

class BudgetLedger {
  constructor(file, limit = 30) {
    this.file = file
    this.limit = limit
    this.entries = new Map()
    if (fs.existsSync(file)) {
      // Fail closed on corrupt accounting rather than silently resetting a budget.
      fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).forEach((line) => {
        const entry = JSON.parse(line)
        if (!entry.id || !Number.isFinite(entry.amount) || entry.amount < 0) throw new Error('预算记录损坏，请核对账单后修复；未自动重置额度')
        this.entries.set(entry.id, entry)
      })
    }
  }

  used() { return Array.from(this.entries.values()).reduce((sum, item) => sum + item.amount, 0) }
  summary() { const used = this.used(); return { limitCny: this.limit, accountedCny: Number(used.toFixed(6)), remainingCny: Number(Math.max(0, this.limit - used).toFixed(6)), note: '开发服务的预算保护记录，非账户账单；失败或用量不明保守保留占用，费用以方舟控制台为准。' } }
  write(entry) {
    fs.mkdirSync(path.dirname(this.file), { recursive: true })
    fs.appendFileSync(this.file, JSON.stringify(entry) + '\n', { mode: 0o600 })
    this.entries.set(entry.id, entry)
  }

  reserve(type) {
    // Conservative pre-call reservation; no automatic retry or expensive-model escalation.
    const amount = type === 'text' || type === 'chat' ? 0.1 : 13
    if (type === 'chat' && Array.from(this.entries.values()).filter(item => item.kind === 'chat').reduce((sum, item) => sum + item.amount, 0) + amount > 5 + 1e-9) throw Object.assign(new Error('问问言合的5元测试预算保护已触发，请核对用量。'), { code: 'BUDGET_LIMIT' })
    if (this.used() + amount > this.limit + 1e-9) throw Object.assign(new Error('开发测试预算保护已触发，请核对用量或改为人工核验。'), { code: 'BUDGET_LIMIT' })
    const entry = { id: randomUUID(), state: 'reserved', amount, at: new Date().toISOString() }
    if (type === 'chat') entry.kind = 'chat'
    this.write(entry)
    return entry.id
  }

  settle(id, usage) {
    const previous = this.entries.get(id)
    if (!previous) return
    const cost = estimateUsage(usage)
    if (cost === null) return
    this.write(Object.assign({}, previous, { id, state: 'estimated', amount: Math.max(cost, 0.000001), at: new Date().toISOString() }))
  }
}

module.exports = { PRICES, estimateUsage, BudgetLedger }
