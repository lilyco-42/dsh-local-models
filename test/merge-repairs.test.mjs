import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeModelRepairs } from '../index.js'

const model = (id, extra = {}) => ({ id, name: id, path: '/tmp/' + id + '.gguf', ...extra })

test('keeps whatever the file gained while the repair ran', () => {
  const fresh = {
    currentId: 'm_a',
    models: [model('m_a', { port: 8200 })],
    saleKeys: [{ id: 'k_1', label: '客户', credits: 5 }],
    saleTopups: [{ at: '2026-12-09T00:00:00Z', credits: 5 }],
  }
  const computed = { models: [model('m_a', { launch: { contextSize: 8192 } })] }
  const merged = mergeModelRepairs(fresh, computed)
  assert.equal(merged.saleKeys.length, 1)
  assert.equal(merged.saleTopups.length, 1)
  assert.equal(merged.models[0].port, 8200)
  assert.equal(merged.models[0].launch.contextSize, 8192)
})

test('a port computed from an empty record is filled in', () => {
  const fresh = { models: [model('m_a')] }
  mergeModelRepairs(fresh, { models: [model('m_a', { port: 8203 })] })
  assert.equal(fresh.models[0].port, 8203)
})

test('an existing port is never overwritten by the older snapshot', () => {
  const fresh = { models: [model('m_a', { port: 8205 })] }
  mergeModelRepairs(fresh, { models: [model('m_a', { port: 8200 })] })
  assert.equal(fresh.models[0].port, 8205)
})

test('a model deleted in the meantime stays deleted', () => {
  const fresh = { models: [model('m_a')] }
  mergeModelRepairs(fresh, { models: [model('m_gone', { launch: { contextSize: 4096 } })] })
  assert.equal(fresh.models.length, 1)
})