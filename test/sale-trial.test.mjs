import { test } from 'node:test'
import assert from 'node:assert/strict'
import { trialBlocked, trialEmailKey } from '../index.js'

const DAY = 24 * 60 * 60 * 1000
const now = 1_800_000_000_000

test('an email digest is stable and case-insensitive', () => {
  assert.equal(trialEmailKey('A@B.co'), trialEmailKey(' a@b.co '))
  assert.notEqual(trialEmailKey('a@b.co'), trialEmailKey('c@d.co'))
  // sha256 hex, never the address itself: the registry is not a mailing list.
  assert.match(trialEmailKey('a@b.co'), /^[0-9a-f]{64}$/)
})

test('an empty registry admits everyone', () => {
  assert.equal(trialBlocked([], '1.2.3.4', trialEmailKey('a@b.co'), now), '')
  assert.equal(trialBlocked(undefined, '1.2.3.4', trialEmailKey('a@b.co'), now), '')
})

test('the same email never gets a second key, however old', () => {
  const row = { at: now - 400 * DAY, ip: '9.9.9.9', emailKey: trialEmailKey('a@b.co') }
  assert.equal(trialBlocked([row], '1.2.3.4', trialEmailKey('a@b.co'), now), 'email_used')
})

test('the same address waits out the window, then may try again', () => {
  const row = { at: now - 1000, ip: '1.2.3.4', emailKey: trialEmailKey('a@b.co') }
  assert.equal(trialBlocked([row], '1.2.3.4', trialEmailKey('c@d.co'), now), 'ip_used')
  assert.equal(trialBlocked([row], '1.2.3.4', trialEmailKey('c@d.co'), now + DAY), '')
  // A different address with a fresh email is fine right away.
  assert.equal(trialBlocked([row], '5.6.7.8', trialEmailKey('c@d.co'), now), '')
})

test('email is checked before address, so a repeat email reads as a repeat', () => {
  const row = { at: now - 1000, ip: '1.2.3.4', emailKey: trialEmailKey('a@b.co') }
  assert.equal(trialBlocked([row], '1.2.3.4', trialEmailKey('a@b.co'), now), 'email_used')
})

test('a malformed row does not block anyone', () => {
  assert.equal(trialBlocked([null, {}, { at: 'x' }], '1.2.3.4', trialEmailKey('a@b.co'), now), '')
})
