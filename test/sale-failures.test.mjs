import test from 'node:test'
import assert from 'node:assert/strict'

import { saleFailureSummary } from '../index.js'

const NOW = 1000000000

test('an empty shop reports nothing, not an error', () => {
  const out = saleFailureSummary([], NOW)
  assert.equal(out.total, 0)
  assert.deepEqual(out.byCode, [])
  assert.equal(out.last, null)
})

test('counts by code, biggest first, ignoring anything older than the window', () => {
  const entries = [
    { at: NOW - 1000, code: 'invalid_key', path: '/v1/chat/completions' },
    { at: NOW - 2000, code: 'rate_limited' },
    { at: NOW - 3000, code: 'invalid_key' },
    { at: NOW - 7200000, code: 'invalid_key' },
  ]
  const out = saleFailureSummary(entries, NOW)
  assert.equal(out.total, 3)
  assert.deepEqual(out.byCode, [{ code: 'invalid_key', n: 2 }, { code: 'rate_limited', n: 1 }])
  assert.equal(out.last.code, 'invalid_key')
})

test('a window shorter than a minute is widened, so nobody asks for 1 ms of truth', () => {
  const out = saleFailureSummary([{ at: NOW - 4000, code: 'bad_json' }], NOW, 1)
  assert.equal(out.windowMs, 60000)
  assert.equal(out.total, 1)
})

test('garbage in the list does not become a phantom failure', () => {
  const out = saleFailureSummary([{ at: 'x' }, null, { code: 'too_large' }], NOW)
  assert.equal(out.total, 0)
})