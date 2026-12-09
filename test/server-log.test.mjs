import test from 'node:test'
import assert from 'node:assert/strict'
import { explainServerLog } from '../index.js'

test('an old build that rejects a flag is explained, not dumped', () => {
  const why = explainServerLog('llama_model_loader: ok' + String.fromCharCode(10) + 'error: unknown argument: --reasoning')
  assert.equal(why.code, 'args')
  assert.match(why.hint, /版本太旧/)
})

test('a taken port is named', () => {
  assert.equal(explainServerLog('error: failed to bind 127.0.0.1:8200: address already in use').code, 'port_busy')
})

test('a broken GPU backend is named', () => {
  assert.equal(explainServerLog('ggml_vulkan: device not found').code, 'backend')
  assert.equal(explainServerLog('ggml_backend_cuda_init: no CUDA devices found').code, 'backend')
})

test('running out of memory is named', () => {
  assert.equal(explainServerLog('ggml_backend_alloc: failed to allocate 4096 MiB').code, 'memory')
})

test('an unreadable model file is named', () => {
  assert.equal(explainServerLog('error loading model: unknown model architecture').code, 'model')
})

test('an unknown failure stays quiet rather than guessing', () => {
  const why = explainServerLog('Segmentation fault (core dumped)')
  assert.equal(why.code, '')
  assert.equal(why.hint, '')
})

test('a missing log is not a crash', () => {
  assert.deepEqual(explainServerLog(undefined), { code: '', hint: '' })
})