import test from 'node:test'
import assert from 'node:assert/strict'
import { saleQuotaReached } from '../index.js'

test('a key without a quota is never blocked', () => {
  assert.equal(saleQuotaReached({ quota: null, spent: 999 }), false)
  assert.equal(saleQuotaReached({}), false)
  assert.equal(saleQuotaReached(undefined), false)
})

test('spending below the quota keeps the key alive', () => {
  assert.equal(saleQuotaReached({ quota: 1, spent: 0.999999 }), false)
})

test('the boundary counts as reached', () => {
  assert.equal(saleQuotaReached({ quota: 0.00002, spent: 0.00002 }), true)
  assert.equal(saleQuotaReached({ quota: 0.00002, spent: 0.000021 }), true)
})

test('a missing spent counter is zero, not NaN', () => {
  assert.equal(saleQuotaReached({ quota: 1 }), false)
})
