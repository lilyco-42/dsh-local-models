import { test } from 'node:test'
import assert from 'node:assert/strict'
import { saleCost } from '../index.js'

test('a call is priced per million tokens', () => {
  assert.equal(saleCost(1000, 2000, 1.5, 6), 0.0135)
})

test('a free tier costs nothing', () => {
  assert.equal(saleCost(500000, 500000, 0, 0), 0)
})

test('the balance keeps micro-credit precision', () => {
  // 1 token at 1 credit per million is the smallest billable amount here.
  assert.equal(saleCost(1, 0, 1, 0), 0.000001)
})

test('a large call does not lose precision', () => {
  assert.equal(saleCost(1e6, 1e6, 2.5, 7.5), 10)
})
