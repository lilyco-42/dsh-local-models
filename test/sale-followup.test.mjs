import test from 'node:test'
import assert from 'node:assert/strict'
import { saleFollowUps, saleFollowUpText } from '../index.js'

const DAY = 86400000
const NOW = Date.parse('2026-12-10T12:00:00.000Z')
const key = (over = {}) => ({ id: 'k_1', label: '王老板', prefix: 'sk-lkr_abc', credits: 100, createdAt: new Date(NOW - 30 * DAY).toISOString(), ...over })

test('a customer with money and calls is left alone', () => {
  const rows = [{ keyId: 'k_1', at: new Date(NOW - DAY).toISOString() }]
  assert.deepEqual(saleFollowUps({ keys: [key()], rows, now: NOW }), [])
})

test('reasons are ordered by urgency, not by key order', () => {
  const keys = [
    key({ id: 'k_idle', label: '闲了', credits: 50 }),
    key({ id: 'k_soon', label: '快到期', expiresAt: NOW + 2 * DAY }),
    key({ id: 'k_broke', label: '没钱了', credits: 0 }),
  ]
  const rows = [{ keyId: 'k_idle', at: new Date(NOW - 20 * DAY).toISOString() }]
  const list = saleFollowUps({ keys, rows, now: NOW })
  assert.deepEqual(list.map((one) => one.reason), ['broke', 'expiring', 'idle'])
})

test('an expired key outranks one that is merely expiring', () => {
  const list = saleFollowUps({
    keys: [key({ id: 'k_a', expiresAt: NOW + DAY }), key({ id: 'k_b', expiresAt: NOW - DAY })],
    rows: [{ keyId: 'k_a', at: new Date(NOW).toISOString() }, { keyId: 'k_b', at: new Date(NOW).toISOString() }],
    now: NOW,
  })
  assert.deepEqual(list.map((one) => one.reason), ['expired', 'expiring'])
})

test('never_used needs a key that is old enough to worry about', () => {
  const fresh = saleFollowUps({ keys: [key({ id: 'k_new', createdAt: new Date(NOW - DAY).toISOString() })], now: NOW })
  assert.deepEqual(fresh, [])
  const stale = saleFollowUps({ keys: [key({ id: 'k_old', createdAt: new Date(NOW - 20 * DAY).toISOString() })], now: NOW })
  assert.equal(stale[0].reason, 'never_used')
})

test('the message carries the number and the deadline, not the word undefined', () => {
  const [soon] = saleFollowUps({ keys: [key({ expiresAt: NOW + 2 * DAY, credits: 3.5 })], now: NOW })
  const text = saleFollowUpText(soon)
  assert.match(text, /2 天后到期/)
  assert.match(text, /3\.500000/)
  assert.ok(!text.includes('undefined'))
})