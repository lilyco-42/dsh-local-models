import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply } from '../index.js'

// The trial ops were once wired to the wrong case labels: `saleTrialSet` fell
// through into the /buy handler and changed saleBuy instead of saleTrial, so the
// panel switch did nothing and every trial claim answered 403. These tests hold
// the ops to the store they name, not the one next door.
const boot = async () => {
  const home = mkdtempSync(join(tmpdir(), 'dsh-trial-op-'))
  process.env.DSH_HOME = home
  let handler = null
  const disposers = []
  const ctx = {
    effect: (fn) => { const off = fn(); if (typeof off === 'function') disposers.push(off) },
    webServer: { register: (route) => { handler = route.handler; return () => {} } },
    get: () => null,
    logger: { info() {}, warn() {} },
  }
  apply(ctx, { modelsDir: 'local-models', salePort: 8891 })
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

test('saleTrialSet writes the trial offer, not the buy page', async () => {
  const node = await boot()
  try {
    const on = await node.call({ op: 'saleTrialSet', enabled: true, credits: 0.25, rpm: 3 })
    assert.equal(on.ok, true)
    assert.equal(on.trial.enabled, true)
    assert.equal(on.trial.credits, 0.25)
    assert.equal(on.trial.rpm, 3)
    const saved = node.store()
    assert.equal(saved.saleTrial.enabled, true)
    assert.equal(saved.saleTrial.credits, 0.25)
    // The neighbour must be untouched: this was the bug.
    assert.equal(saved.saleBuy?.enabled, undefined)
    assert.equal(saved.saleBuy?.credits, undefined)
  } finally { node.stop() }
})

test('saleTrialSet can price one field without resetting the rest', async () => {
  const node = await boot()
  try {
    await node.call({ op: 'saleTrialSet', enabled: true, credits: 0.5, dailyQuota: 0.1 })
    const again = await node.call({ op: 'saleTrialSet', rpm: 9 })
    assert.equal(again.trial.enabled, true)
    assert.equal(again.trial.credits, 0.5)
    assert.equal(again.trial.dailyQuota, 0.1)
    assert.equal(again.trial.rpm, 9)
  } finally { node.stop() }
})

test('saleTrialReset clears who took one and keeps the offer open', async () => {
  const node = await boot()
  try {
    await node.call({ op: 'saleTrialSet', enabled: true, credits: 0.5 })
    const storePath = join(process.env.DSH_HOME, 'local-models', 'models.json')
    const saved = node.store()
    saved.saleTrials = [{ at: Date.now(), ip: '1.2.3.4', emailKey: 'x'.repeat(64) }]
    const { writeFileSync } = await import('node:fs')
    writeFileSync(storePath, JSON.stringify(saved))
    const reset = await node.call({ op: 'saleTrialReset' })
    assert.equal(reset.ok, true)
    assert.deepEqual(node.store().saleTrials, [])
    assert.equal(node.store().saleTrial.enabled, true)
  } finally { node.stop() }
})