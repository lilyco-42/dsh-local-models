import test from 'node:test'
import assert from 'node:assert/strict'
import { saleRouteOf, SALE_ROUTES } from '../index.js'

test('the four customer routes map to their handler kind', () => {
  assert.equal(saleRouteOf('/v1/chat/completions'), 'chat')
  assert.equal(saleRouteOf('/v1/completions'), 'chat')
  assert.equal(saleRouteOf('/v1/responses'), 'chat')
  assert.equal(saleRouteOf('/v1/embeddings'), 'embeddings')
})

test('llama-server helper routes are not forwarded', () => {
  for (const path of ['/props', '/metrics', '/slots', '/health', '/v1/models/../props']) {
    assert.equal(saleRouteOf(path), '', path)
  }
})

test('traversal and near-misses do not sneak through', () => {
  assert.equal(saleRouteOf('/v1/chat/completions/../props'), '')
  assert.equal(saleRouteOf('/V1/chat/completions'), '')
  assert.equal(saleRouteOf('/v1/chat/completions '), '')
  assert.equal(saleRouteOf(undefined), '')
})

test('the table is frozen so a caller cannot widen it at runtime', () => {
  assert.equal(Object.isFrozen(SALE_ROUTES), true)
  assert.throws(() => { SALE_ROUTES['/props'] = 'chat' }, TypeError)
})
