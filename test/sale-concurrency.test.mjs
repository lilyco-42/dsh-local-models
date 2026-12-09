import test from 'node:test'
import assert from 'node:assert/strict'
import { saleConcurrencyBlocked } from '../index.js'

test('no cap never blocks', () => {
  assert.equal(saleConcurrencyBlocked(9, 0), false)
  assert.equal(saleConcurrencyBlocked(9, null), false)
  assert.equal(saleConcurrencyBlocked(9, undefined), false)
})

test('blocks only at the cap', () => {
  assert.equal(saleConcurrencyBlocked(0, 1), false)
  assert.equal(saleConcurrencyBlocked(1, 1), true)
  assert.equal(saleConcurrencyBlocked(2, 1), true)
  assert.equal(saleConcurrencyBlocked(3, 4), false)
})

test('a released slot lets the next request through', () => {
  const cap = 2
  assert.equal(saleConcurrencyBlocked(2, cap), true)
  assert.equal(saleConcurrencyBlocked(1, cap), false)
})

test('garbage input is not a block', () => {
  assert.equal(saleConcurrencyBlocked('x', 2), false)
  assert.equal(saleConcurrencyBlocked(1, 'x'), false)
})