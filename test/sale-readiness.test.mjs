import test from 'node:test'
import assert from 'node:assert/strict'

import { saleReadiness } from '../index.js'

const full = {
  serverExeFound: true,
  enabled: true,
  publicUrl: 'https://api.example.com/v1',
  catalog: [{ id: 'local/a', ready: true }],
  keys: [{ id: 'k1' }],
  trial: { enabled: false },
  buy: { enabled: true },
}

test('a fresh install has seven open items and nothing done', () => {
  const { steps, done, total } = saleReadiness({})
  assert.equal(total, 7)
  assert.equal(done, 0)
  assert.deepEqual(steps.map((one) => one.key), [
    'runtime', 'model', 'running', 'selling', 'publicUrl', 'keys', 'entry',
  ])
})

test('a working shop ticks every box', () => {
  const { steps, done, total } = saleReadiness(full)
  assert.equal(done, total)
  assert.ok(steps.every((one) => one.done))
})

test('a stopped model does not count as running, nor does an unpriced public url', () => {
  const view = { ...full, catalog: [{ id: 'local/a', ready: false }], publicUrl: 'api.example.com' }
  const done = Object.fromEntries(saleReadiness(view).steps.map((one) => [one.key, one.done]))
  assert.equal(done.running, false)
  assert.equal(done.publicUrl, false)
})

test('a trial alone is enough of a door for a stranger', () => {
  const done = Object.fromEntries(
    saleReadiness({ ...full, buy: { enabled: false }, trial: { enabled: true } }).steps.map((one) => [one.key, one.done]),
  )
  assert.equal(done.entry, true)
  const shut = Object.fromEntries(
    saleReadiness({ ...full, buy: { enabled: false }, trial: { enabled: false } }).steps.map((one) => [one.key, one.done]),
  )
  assert.equal(shut.entry, false)
})