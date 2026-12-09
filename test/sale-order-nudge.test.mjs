import test from 'node:test'
import assert from 'node:assert/strict'
import { saleOrderNudges, saleOrderNudgeText } from '../index.js'

const HOUR = 3600000
const NOW = Date.parse('2026-12-10T12:00:00.000Z')
const order = (over = {}) => ({ id: 'ORDAAAAAAAA-0001', status: 'pending', emailHint: 'wa***@example.com', credits: 10, yuan: 1, at: new Date(NOW - 30 * HOUR).toISOString(), ...over })

test('a fresh order is not chased yet', () => {
  assert.deepEqual(saleOrderNudges({ orders: [order({ at: new Date(NOW - 2 * HOUR).toISOString() })], now: NOW }), [])
})

test('an unpaid order over a day old is the first thing to chase', () => {
  const [one] = saleOrderNudges({ orders: [order()], now: NOW })
  assert.equal(one.reason, 'order_stale')
  assert.equal(one.kind, 'order')
  assert.equal(one.hours, 30)
  assert.equal(one.credits, 10)
})

test('paid and cancelled orders are not nagged', () => {
  const list = saleOrderNudges({
    orders: [order({ id: 'A', status: 'paid' }), order({ id: 'B', status: 'cancelled' }), order({ id: 'C' })],
    now: NOW,
  })
  assert.deepEqual(list.map((one) => one.id), ['C'])
})

test('the longest wait comes first', () => {
  const list = saleOrderNudges({
    orders: [order({ id: 'new', at: new Date(NOW - 26 * HOUR).toISOString() }), order({ id: 'old', at: new Date(NOW - 96 * HOUR).toISOString() })],
    now: NOW,
  })
  assert.deepEqual(list.map((one) => one.id), ['old', 'new'])
})

test('the message names the order and the money', () => {
  const [one] = saleOrderNudges({ orders: [order()], now: NOW })
  const text = saleOrderNudgeText(one)
  assert.match(text, /ORDAAAAAAAA-0001/)
  assert.match(text, /10 积分 \/ 1 元/)
  assert.match(text, /30 小时/)
  assert.ok(!text.includes('undefined'))
})