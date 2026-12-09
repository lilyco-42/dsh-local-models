import test from 'node:test'
import assert from 'node:assert/strict'

import { saleDigestDue } from '../index.js'

const at = (iso) => Date.parse(iso)

test('not due before the configured time', () => {
  assert.equal(saleDigestDue('', '09:30', at('2026-12-09T01:29:00Z')), '')
})

test('due once the local clock passes it', () => {
  const day = saleDigestDue('', '09:30', at('2026-12-09T09:31:00+08:00'))
  assert.equal(day, '2026-12-09')
})

test('the same day is never reported twice', () => {
  assert.equal(saleDigestDue('2026-12-09', '09:30', at('2026-12-09T23:00:00+08:00')), '')
})

test('yesterday was reported, so the moment today opens is still due', () => {
  assert.equal(saleDigestDue('2026-12-08', '09:30', at('2026-12-09T10:00:00+08:00')), '2026-12-09')
  // 00:05 has not reached 09:30 yet: a new day is not an excuse to send early.
  assert.equal(saleDigestDue('2026-12-09', '09:30', at('2026-12-10T00:05:00+08:00')), '')
})

test('a broken or empty time never fires', () => {
  assert.equal(saleDigestDue('', '', at('2026-12-09T12:00:00+08:00')), '')
  assert.equal(saleDigestDue('', '25:00', at('2026-12-09T12:00:00+08:00')), '')
  assert.equal(saleDigestDue('', '9', at('2026-12-09T12:00:00+08:00')), '')
  assert.equal(saleDigestDue('', '0900', at('2026-12-09T12:00:00+08:00')), '')
})