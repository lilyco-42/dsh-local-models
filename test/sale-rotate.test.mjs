import test from 'node:test'
import assert from 'node:assert/strict'
import { saleRotateEntry } from '../index.js'

const entry = () => ({
  id: 'k_1',
  label: '老王',
  prefix: 'sk-oldpre',
  hash: 'a'.repeat(64),
  credits: 7.5,
  spent: 2.5,
  quota: 10,
  models: ['local/m_a'],
  rpm: 30,
  concurrency: 1,
  requests: 12,
  createdAt: '2026-12-01T00:00:00.000Z',
  expiresAt: 1893456000000,
  disabled: false,
})

test('rotation changes the secret and nothing else', () => {
  const before = entry()
  const after = saleRotateEntry(before, 'sk-newsecretvalue', 'b'.repeat(64), '2026-12-10T00:00:00.000Z')
  assert.equal(after.hash, 'b'.repeat(64))
  assert.equal(after.prefix, 'sk-newsecr')
  assert.equal(after.rotatedAt, '2026-12-10T00:00:00.000Z')
  for (const field of ['id', 'label', 'credits', 'spent', 'quota', 'models', 'rpm', 'concurrency', 'requests', 'createdAt', 'expiresAt', 'disabled']) {
    assert.deepEqual(after[field], before[field], field)
  }
})

test('the old object is left untouched', () => {
  const before = entry()
  saleRotateEntry(before, 'sk-brandnew', 'c'.repeat(64), 'now')
  assert.equal(before.hash, 'a'.repeat(64))
  assert.equal(before.prefix, 'sk-oldpre')
  assert.equal(before.rotatedAt, undefined)
})

test('a short secret still yields a usable prefix', () => {
  const after = saleRotateEntry(entry(), 'sk-abc', 'd'.repeat(64), 'now')
  assert.equal(after.prefix, 'sk-abc')
})