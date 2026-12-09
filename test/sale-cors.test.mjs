import test from 'node:test'
import assert from 'node:assert/strict'
import { saleCorsOrigin } from '../index.js'

test('no list means no browser access', () => {
  assert.equal(saleCorsOrigin('', 'https://app.example.com'), '')
  assert.equal(saleCorsOrigin([], 'https://app.example.com'), '')
  assert.equal(saleCorsOrigin(null, 'https://app.example.com'), '')
})

test('an exact origin is echoed back verbatim', () => {
  assert.equal(saleCorsOrigin('https://app.example.com', 'https://app.example.com'), 'https://app.example.com')
  assert.equal(saleCorsOrigin('https://app.example.com', 'https://App.Example.com'), 'https://App.Example.com')
  assert.equal(saleCorsOrigin('https://app.example.com:8443', 'https://app.example.com:8443'), 'https://app.example.com:8443')
})

test('a different port or scheme is a different site', () => {
  assert.equal(saleCorsOrigin('https://app.example.com', 'https://app.example.com:8443'), '')
  assert.equal(saleCorsOrigin('https://app.example.com', 'http://app.example.com'), '')
  assert.equal(saleCorsOrigin('https://app.example.com', 'https://evil.example.com'), '')
})

test('a subdomain rule also covers the apex', () => {
  assert.equal(saleCorsOrigin('*.example.com', 'https://a.example.com'), 'https://a.example.com')
  assert.equal(saleCorsOrigin('*.example.com', 'https://deep.a.example.com'), 'https://deep.a.example.com')
  assert.equal(saleCorsOrigin('*.example.com', 'https://example.com'), 'https://example.com')
  assert.equal(saleCorsOrigin('*.example.com', 'https://example.com.evil.net'), '')
})

test('star opens the shop to every site and only when asked', () => {
  assert.equal(saleCorsOrigin('*', 'http://localhost:3000'), 'http://localhost:3000')
  assert.equal(saleCorsOrigin('https://a.com, *', 'http://localhost:3000'), 'http://localhost:3000')
  assert.equal(saleCorsOrigin('https://a.com', 'http://localhost:3000'), '')
})

test('a request without an Origin header is never a CORS request', () => {
  assert.equal(saleCorsOrigin('*', ''), '')
  assert.equal(saleCorsOrigin('*', undefined), '')
})