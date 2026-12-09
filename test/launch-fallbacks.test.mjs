import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nextAttempt } from '../index.js'

const argv = [
  '--model', '/models/a.gguf',
  '--n-gpu-layers', '99',
  '--ctx-size', '8192',
  '--flash-attn', 'on',
  '--cache-type-k', 'q4_0',
  '--cache-type-v', 'q4_0',
  '--jinja',
  '--reasoning', 'off',
  '--port', '8200',
]

test('the newest line wins when the log holds several failures', () => {
  const log = [
    'error: unknown argument: --flash-attn',
    'error: unknown argument: --reasoning',
  ].join('\n')
  assert.deepEqual(nextAttempt(argv, [], log).dropped, ['--reasoning'])
})

test('an unrecognised log drops the first optional group still present', () => {
  assert.deepEqual(nextAttempt(argv, [], 'boom').dropped, ['--flash-attn'])
  assert.deepEqual(nextAttempt(argv, ['--flash-attn'], 'boom').dropped, ['--flash-attn', '--cache-type'])
})

test('nothing optional left means no further attempt', () => {
  const bare = ['--model', '/m.gguf', '--ctx-size', '4096', '--port', '1']
  assert.equal(nextAttempt(bare, [], 'unknown argument: --reasoning'), null)
})
