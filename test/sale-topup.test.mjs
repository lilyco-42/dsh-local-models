import { test } from 'node:test'
import assert from 'node:assert/strict'
import { saleBrokeHint } from '../index.js'

test('an exhausted balance says how much is left, at micro precision', () => {
  assert.equal(saleBrokeHint(0), '余额不足：0.000000 积分。请联系卖家充值后重试')
})

test('a negative balance is shown as it is, not clamped', () => {
  assert.equal(saleBrokeHint(-9.5, ''), '余额不足：-9.500000 积分。请联系卖家充值后重试')
})

test("the seller's note replaces the generic advice", () => {
  assert.equal(saleBrokeHint(0.0001, ' 微信转账 30 元 '), '余额不足：0.000100 积分。充值方式：微信转账 30 元')
})

test('a blank note falls back to the generic advice', () => {
  assert.equal(saleBrokeHint(1, '   '), '余额不足：1.000000 积分。请联系卖家充值后重试')
})
