import test from 'node:test'
import assert from 'node:assert/strict'
import { restartPlan } from '../index.js'

const T0 = 1_700_000_000_000

test('first crash is restarted after two seconds', () => {
  const plan = restartPlan(null, 3, T0)
  assert.equal(plan.allowed, true)
  assert.equal(plan.count, 1)
  assert.equal(plan.delay, 2000)
  assert.equal(plan.first, T0)
})

test('the delay grows with the attempt', () => {
  const plan = restartPlan({ count: 2, first: T0 }, 3, T0 + 5000)
  assert.equal(plan.allowed, true)
  assert.equal(plan.count, 3)
  assert.equal(plan.delay, 6000)
})

test('a model that keeps dying is left alone', () => {
  const plan = restartPlan({ count: 3, first: T0 }, 3, T0 + 6000)
  assert.equal(plan.allowed, false)
  assert.equal(plan.delay, 0)
  assert.equal(plan.count, 3)
})

test('a crash after the window is a new incident', () => {
  const plan = restartPlan({ count: 3, first: T0 }, 3, T0 + 601_000)
  assert.equal(plan.allowed, true)
  assert.equal(plan.count, 1)
  assert.equal(plan.first, T0 + 601_000)
})

test('a non-positive cap never restarts', () => {
  assert.equal(restartPlan(null, 0, T0).allowed, false)
  assert.equal(restartPlan(null, -1, T0).allowed, false)
})

test('a corrupt record is treated as the first crash', () => {
  const plan = restartPlan({ count: 'x', first: null }, 3, T0)
  assert.equal(plan.allowed, true)
  assert.equal(plan.count, 1)
})