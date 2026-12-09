import test from 'node:test'
import assert from 'node:assert/strict'
import { saleExpired, saleDaysLeft } from '../index.js'

const DAY = 86400000

test('a key without a deadline never expires', () => {
  assert.equal(saleExpired({}), false)
  assert.equal(saleExpired({ expiresAt: null }), false)
  assert.equal(saleDaysLeft({ expiresAt: null }), null)
})

test('the deadline is a timestamp, so restarts do not reset it', () => {
  const now = Date.parse('2026-12-10T00:00:00Z')
  const entry = { expiresAt: now + 3 * DAY }
  assert.equal(saleExpired(entry, now), false)
  assert.equal(saleDaysLeft(entry, now), 3)
  assert.equal(saleDaysLeft(entry, now + 2 * DAY), 1)
  assert.equal(saleExpired(entry, now + 3 * DAY), true)
  assert.equal(saleDaysLeft(entry, now + 3 * DAY), 0)
})

test('a partial day rounds up, so a key never dies early', () => {
  const now = Date.parse('2026-12-10T00:00:00Z')
  assert.equal(saleDaysLeft({ expiresAt: now + 1000 }, now), 1)
})

test('a garbage deadline is treated as no deadline, not as expired', () => {
  assert.equal(saleExpired({ expiresAt: 'tomorrow' }), false)
  assert.equal(saleDaysLeft({ expiresAt: 'tomorrow' }), null)
  assert.equal(saleExpired({ expiresAt: 0 }), false)
})