import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply, maskEmail, orderNotice } from '../index.js'

// A new order used to sit in the store until the seller opened the panel or ran
// --orders. The notification is a plain POST so any phone service will do, but
// it must never carry a secret and never make the customer wait.

test('maskEmail keeps the domain, drops the person', () => {
  assert.equal(maskEmail('Paolo.Xu@Example.com'), 'pa***@example.com')
  assert.equal(maskEmail('a@b.cn'), 'a***@b.cn')
  assert.equal(maskEmail(''), '')
  assert.equal(maskEmail('nonsense'), 'no***')
})

test('orderNotice names the order and nothing secret', () => {
  const notice = orderNotice({
    order: { id: 'ORDM-1', credits: 10, yuan: 1, emailHint: 'pa***@example.com', keyPlain: 'sk-should-not-leak' },
    note: '微信转账后联系卖家确认',
    publicUrl: 'https://shop.example.com/v1',
  })
  assert.match(notice.text, /ORDM-1/)
  assert.match(notice.text, /10 积分/)
  assert.match(notice.text, /--confirm ORDM-1/)
  const json = JSON.stringify(notice)
  assert.equal(json.includes('sk-should-not-leak'), false)
  assert.equal(notice.payload.event, 'order.created')
  assert.equal(notice.payload.order.email, 'pa***@example.com')
})

const boot = async () => {
  const home = mkdtempSync(join(tmpdir(), 'dsh-notify-'))
  process.env.DSH_HOME = home
  let handler = null
  const disposers = []
  const ctx = {
    effect: (fn) => { const off = fn(); if (typeof off === 'function') disposers.push(off) },
    webServer: { register: (route) => { handler = route.handler; return () => {} } },
    get: () => null,
    logger: { info() {}, warn() {} },
  }
  apply(ctx, { modelsDir: 'local-models', salePort: 8894 })
  await new Promise((one) => setTimeout(one, 200))
  const call = (body) => new Promise((resolve) => {
    const req = new EventEmitter()
    req.url = '/local-models/api'
    req.method = 'POST'
    req.headers = { 'x-local-models': '1', 'content-type': 'application/json', origin: 'http://127.0.0.1' }
    req.socket = { remoteAddress: '127.0.0.1' }
    const res = { writeHead: () => {}, setHeader: () => {}, end: (text) => resolve(JSON.parse(text)) }
    handler(req, res)
    req.emit('data', Buffer.from(JSON.stringify(body)))
    req.emit('end')
  })
  const store = () => JSON.parse(readFileSync(join(home, 'local-models', 'models.json'), 'utf8'))
  const stop = () => { for (const off of disposers) off(); rmSync(home, { recursive: true, force: true }) }
  return { call, store, stop }
}

test('saleNotifySet stores the webhook and sends a JSON sample', async () => {
  const node = await boot()
  const seen = []
  const original = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    seen.push({ url, init })
    return { ok: true, status: 200 }
  }
  try {
    const saved = await node.call({ op: 'saleNotifySet', url: 'https://hook.example.test/order', format: 'json', test: true })
    assert.equal(saved.ok, true)
    assert.equal(node.store().saleNotifyUrl, 'https://hook.example.test/order')
    assert.equal(node.store().saleNotifyFormat, 'json')
    assert.equal(seen.length, 1)
    assert.equal(seen[0].url, 'https://hook.example.test/order')
    assert.equal(seen[0].init.method, 'POST')
    assert.match(seen[0].init.headers['content-type'], /application\/json/)
    const payload = JSON.parse(seen[0].init.body)
    assert.equal(payload.event, 'order.created')
    assert.equal(payload.order.id, 'TEST-0000')
    assert.equal(saved.notify.last.ok, true)
  } finally {
    globalThis.fetch = original
    node.stop()
  }
})

test('text format posts plain text and a failing hook is recorded, not thrown', async () => {
  const node = await boot()
  const seen = []
  const original = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    seen.push({ url, init })
    throw new Error('EHOSTUNREACH')
  }
  try {
    const saved = await node.call({ op: 'saleNotifySet', url: 'https://hook.example.test/text', format: 'text', test: true })
    assert.equal(saved.ok, true)
    assert.match(seen[0].init.headers['content-type'], /text\/plain/)
    assert.match(seen[0].init.body, /新订单 TEST-0000/)
    assert.equal(saved.notify.last.ok, false)
    assert.match(saved.notify.last.error, /EHOSTUNREACH/)
  } finally {
    globalThis.fetch = original
    node.stop()
  }
})

test('a bare URL is refused and an empty one clears the hook', async () => {
  const node = await boot()
  try {
    const bad = await node.call({ op: 'saleNotifySet', url: 'hook.example.test' })
    assert.equal(bad.ok, false)
    await node.call({ op: 'saleNotifySet', url: 'https://hook.example.test/order' })
    assert.equal(node.store().saleNotifyUrl, 'https://hook.example.test/order')
    await node.call({ op: 'saleNotifySet', url: '' })
    assert.equal(node.store().saleNotifyUrl, '')
  } finally { node.stop() }
})