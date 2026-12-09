import test from 'node:test'
import assert from 'node:assert/strict'
import { saleBrief } from '../index.js'

const HOUR = 3600000
const NOW = Date.parse('2026-12-10T12:00:00.000Z')
const iso = (ms) => new Date(ms).toISOString()
const row = (over = {}) => ({ keyId: 'k_1', label: '老王', prefix: 'sk-lkr_a', credits: 0.001, promptTokens: 30, completionTokens: 20, at: iso(NOW - HOUR), ...over })
const key = (over = {}) => ({ id: 'k_1', label: '老王', credits: 5, createdAt: iso(NOW - 30 * 86400000), ...over })

test('a quiet day says so instead of printing zeros', () => {
  const brief = saleBrief({ rows: [], keys: [], orders: [], now: NOW })
  assert.equal(brief.today.calls, 0)
  assert.match(brief.text, /今天还没有调用/)
  assert.match(brief.text, /没有待确认的订单，也没有要联系的客户/)
})

test('today counts only today, not the whole ledger', () => {
  const rows = [row(), row({ at: iso(NOW - 3 * 86400000), credits: 9, promptTokens: 999, completionTokens: 999 })]
  const brief = saleBrief({ rows, keys: [key()], orders: [], now: NOW })
  assert.equal(brief.today.calls, 1)
  assert.equal(brief.today.tokens, 50)
  assert.equal(brief.today.credits, 0.001)
})

test('unpaid orders and broke customers both show up in one sentence', () => {
  const brief = saleBrief({
    rows: [],
    keys: [key({ id: 'k_2', label: '小李', credits: 0 })],
    orders: [{ id: 'ORDAAAAAAAA-0001', status: 'pending', emailHint: 'wa***@example.com', credits: 10, yuan: 1, at: iso(NOW - 30 * HOUR) }],
    now: NOW,
  })
  assert.equal(brief.pendingOrders, 1)
  assert.equal(brief.urgent, 2)
  assert.match(brief.text, /待确认订单 1 张 · 最久的等了 30 小时/)
  assert.match(brief.text, /下单未付款/)
  assert.match(brief.text, /余额用完/)
  assert.ok(!brief.text.includes('undefined'))
})

test('the biggest spender of the day is named once', () => {
  const rows = [row(), row({ keyId: 'k_2', label: '小李', credits: 0.5 })]
  const brief = saleBrief({ rows, keys: [key(), key({ id: 'k_2', label: '小李' })], orders: [], now: NOW })
  assert.equal(brief.top.label, '小李')
  assert.match(brief.text, /今天花得最多：小李 0\.500000 积分/)
})