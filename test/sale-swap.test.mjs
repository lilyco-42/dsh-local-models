import test from 'node:test'
import assert from 'node:assert/strict'

import { saleIdleMs, saleSwapAllowed } from '../index.js'

test('a threshold of zero or nonsense never allows a swap', () => {
  assert.equal(saleSwapAllowed(3600000, 0), false)
  assert.equal(saleSwapAllowed(3600000, -5), false)
  assert.equal(saleSwapAllowed(3600000, NaN), false)
  assert.equal(saleSwapAllowed(3600000, Infinity), false)
})

test('idle time has to reach the threshold, not just approach it', () => {
  assert.equal(saleSwapAllowed(999, 1000), false)
  assert.equal(saleSwapAllowed(1000, 1000), true)
  assert.equal(saleSwapAllowed(1001, 1000), true)
})

test('an unknown idle time never swaps: it could be serving a stream right now', () => {
  assert.equal(saleSwapAllowed(NaN, 1000), false)
  assert.equal(saleSwapAllowed(undefined, 1000), false)
})

test('idle is measured from whichever happened last, the call or the load', () => {
  const now = 10_000_000
  assert.equal(saleIdleMs(now - 500, now - 9000, now), 500)
  assert.equal(saleIdleMs(now - 9000, now - 500, now), 500)
  // never called and never recorded a start: unknown, not 'idle forever'
  assert.equal(saleIdleMs(0, 0, now), 0)
  assert.equal(saleIdleMs(now + 5000, 0, now), 0)
})