import test from 'node:test'
import assert from 'node:assert/strict'
import { saleOrderId, salePlanOf, salePlanList, saleOrderTake } from '../index.js'

test('an order id fits on a payment note', () => {
  const id = saleOrderId(Date.parse('2026-12-10T12:00:00Z'), () => 0.5)
  assert.match(id, /^ORD[0-9A-Z]+-[0-9A-Z]{4}$/)
  assert.ok(id.length <= 20, id)
})

test('a customer can only buy a plan the seller published', () => {
  const plans = [{ credits: 10, yuan: 1 }, { credits: 50, yuan: 5 }]
  assert.deepEqual(salePlanOf(plans, 50), { credits: 50, yuan: 5 })
  // The page posts a string from a radio button; Number() must not leak into the plan.
  assert.deepEqual(salePlanOf(plans, '50'), { credits: 50, yuan: 5 })
  assert.equal(salePlanOf(plans, 999), null)
  assert.equal(salePlanOf(plans, 0), null)
  assert.equal(salePlanOf(undefined, 10), null)
})

test('the plan editor drops nonsense instead of publishing it', () => {
  const plans = salePlanList([
    { credits: 10, yuan: 1 },
    { credits: 0, yuan: 1 },
    { credits: 20, yuan: -1 },
    { credits: 'x', yuan: 1 },
    { credits: 1e9, yuan: 9 },
  ])
  assert.deepEqual(plans, [{ credits: 10, yuan: 1 }])
})

test('the key is handed out once and then erased', () => {
  const order = { status: 'paid', keyPlain: 'sk-secret' }
  assert.equal(saleOrderTake(order), 'sk-secret')
  assert.equal(order.keyPlain, null)
  assert.equal(saleOrderTake(order), null)
  assert.equal(saleOrderTake({ status: 'pending', keyPlain: 'sk-x' }), null)
})