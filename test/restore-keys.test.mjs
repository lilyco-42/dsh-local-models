import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeRestoredKeys } from '../index.js'

const digest = (seed) => seed.toString(16).padStart(64, '0')

test('a restored key is usable again under its original secret', () => {
  const backup = [{ id: 'k_1', label: '王老板', hash: digest(1), credits: 7, models: ['local/m_a'] }]
  const { keys, added } = mergeRestoredKeys([], backup)
  assert.equal(added, 1)
  assert.equal(keys[0].hash, digest(1))
  assert.equal(keys[0].credits, 7)
  assert.deepEqual(keys[0].models, ['local/m_a'])
})

test('a live key wins over its older backup copy', () => {
  const live = [{ id: 'k_1', label: '王老板', hash: digest(1), credits: 3 }]
  const { keys, added } = mergeRestoredKeys(live, [{ id: 'k_1', label: '王老板', hash: digest(1), credits: 99 }])
  assert.equal(added, 0)
  assert.equal(keys[0].credits, 3)
})

test('entries without a sha256 hash are refused', () => {
  const { added } = mergeRestoredKeys([], [{ label: 'x' }, { hash: 'deadbeef' }, null, { hash: digest(9) }])
  assert.equal(added, 1)
})

test('missing optional fields come back sane, not undefined', () => {
  const { keys } = mergeRestoredKeys([], [{ hash: digest(2) }])
  const one = keys[0]
  assert.equal(one.credits, null)
  assert.equal(one.rpm, 0)
  assert.deepEqual(one.models, [])
  assert.match(one.id, /^k_/)
})