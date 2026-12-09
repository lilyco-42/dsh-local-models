import { test } from 'node:test'
import assert from 'node:assert/strict'
import { saleDailyReached, saleDayKey } from '../index.js'

test('a day key is the local calendar date, zero padded', () => {
  assert.equal(saleDayKey(new Date(2026, 0, 9, 23, 59, 59)), '2026-01-09')
  assert.equal(saleDayKey(new Date(2026, 11, 31, 0, 0, 1)), '2026-12-31')
  // 23:30 local is already the next UTC day in +08:00: the seller's midnight wins.
  assert.equal(saleDayKey(new Date(2026, 5, 1, 23, 30)), '2026-06-01')
})

test('no daily cap never blocks', () => {
  assert.equal(saleDailyReached({ dailyQuota: null, dailySpent: 1e9 }, '2026-06-01'), false)
  assert.equal(saleDailyReached({}, '2026-06-01'), false)
  assert.equal(saleDailyReached(null, '2026-06-01'), false)
})

test('the cap blocks once today spend reaches it', () => {
  const day = '2026-06-01'
  assert.equal(saleDailyReached({ dailyQuota: 10, dailySpent: 9.999999, dailyDay: day }, day), false)
  assert.equal(saleDailyReached({ dailyQuota: 10, dailySpent: 10, dailyDay: day }, day), true)
  assert.equal(saleDailyReached({ dailyQuota: 10, dailySpent: 12, dailyDay: day }, day), true)
})

test('yesterday spend never blocks today, even when it is over the cap', () => {
  assert.equal(saleDailyReached({ dailyQuota: 10, dailySpent: 500, dailyDay: '2026-05-31' }, '2026-06-01'), false)
  // A key written before daily caps existed has no day at all.
  assert.equal(saleDailyReached({ dailyQuota: 10, dailySpent: 500 }, '2026-06-01'), false)
})
