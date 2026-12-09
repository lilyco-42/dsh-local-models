import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const repo = new URL('..', import.meta.url).pathname
const { writeJson } = await import('file://' + repo + 'index.js')

const dir = () => mkdtempSync(join(tmpdir(), 'dsh-writejson-'))

test('a write leaves no temp file behind', () => {
  const root = dir()
  const file = join(root, 'store.json')
  writeJson(file, { a: 1 }, 0o600)
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { a: 1 })
  assert.deepEqual(readdirSync(root), ['store.json'])
  assert.equal(statSync(file).mode & 0o777, 0o600)
})

test('a failed write keeps the previous store intact', () => {
  const root = dir()
  const file = join(root, 'store.json')
  writeJson(file, { keys: 3 }, 0o600)
  const circular = {}
  circular.self = circular
  assert.throws(() => writeJson(file, circular, 0o600))
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { keys: 3 })
  assert.deepEqual(readdirSync(root), ['store.json'])
})

test('overwriting keeps the file parseable at every step', () => {
  const root = dir()
  const file = join(root, 'store.json')
  writeFileSync(file, JSON.stringify({ seed: true }))
  for (let i = 0; i < 20; i += 1) {
    writeJson(file, { i, payload: 'x'.repeat(4096) }, 0o600)
    assert.equal(JSON.parse(readFileSync(file, 'utf8')).i, i)
  }
  assert.deepEqual(readdirSync(root), ['store.json'])
})