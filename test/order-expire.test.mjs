import { test } from 'node:test'
import assert from 'node:assert/strict'
import { saleOrderExpire } from '../index.js'

const HOUR = 3600000
const now = Date.UTC(2026, 11, 9, 12, 0, 0)
const order = (id, status, hoursAgo) => ({ id, status, at: now - hoursAgo * HOUR, credits: 10, yuan: 1 })

test('closes a pending order past its deadline', () => {
  assert.deepEqual(saleOrderExpire([order('ORD-A', 'pending', 49)], { now }), ['ORD-A'])
})

test('leaves a fresh pending order alone', () => {
  assert.deepEqual(saleOrderExpire([order('ORD-B', 'pending', 47)], { now }), [])
})

test('never touches paid or cancelled orders', () => {
  const list = [order('ORD-C', 'paid', 500), order('ORD-D', 'cancelled', 500), order('ORD-E', 'expired', 500)]
  assert.deepEqual(saleOrderExpire(list, { now }), [])
})

test('honours a custom window, and zero or negative disables expiry', () => {
  const list = [order('ORD-F', 'pending', 5)]
  assert.deepEqual(saleOrderExpire(list, { now, hours: 4 }), ['ORD-F'])
  assert.deepEqual(saleOrderExpire(list, { now, hours: 0 }), [])
  assert.deepEqual(saleOrderExpire(list, { now, hours: -1 }), [])
})

test('ignores records with no usable timestamp and junk input', () => {
  assert.deepEqual(saleOrderExpire([{ id: 'ORD-G', status: 'pending' }], { now }), [])
  assert.deepEqual(saleOrderExpire(null, { now }), [])
  assert.deepEqual(saleOrderExpire(undefined), [])
})