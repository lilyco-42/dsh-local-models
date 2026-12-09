import test from 'node:test'
import assert from 'node:assert/strict'
import { saleQueueFull } from '../index.js'

test('no ceiling means never full', () => {
  assert.equal(saleQueueFull(0, 0), false)
  assert.equal(saleQueueFull(99, 0), false)
  assert.equal(saleQueueFull(99, null), false)
  assert.equal(saleQueueFull(99, ''), false)
})

test('the ceiling is reached, not exceeded', () => {
  assert.equal(saleQueueFull(0, 2), false)
  assert.equal(saleQueueFull(1, 2), false)
  assert.equal(saleQueueFull(2, 2), true)
  assert.equal(saleQueueFull(3, 2), true)
})

test('a negative or nonsense ceiling is treated as unlimited', () => {
  assert.equal(saleQueueFull(5, -1), false)
  assert.equal(saleQueueFull(5, 'many'), false)
})