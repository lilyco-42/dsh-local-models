import test from 'node:test'
import assert from 'node:assert/strict'
import { diagnoseNextSteps } from '../index.js'

const has = (steps, needle) => steps.some((s) => s.includes(needle))

test('a missing server binary gives platform-specific unblock steps', () => {
  const win = diagnoseNextSteps({ platform: 'win32', serverExeFound: false, hardware: { backend: 'vulkan', vramMiB: 8192 }, models: [] })
  assert.ok(has(win, '下载运行时'))
  assert.ok(has(win, 'PowerShell'))
  assert.ok(!has(win, 'ldd'))

  const lin = diagnoseNextSteps({ platform: 'linux', serverExeFound: false, hardware: { backend: 'vulkan', vramMiB: 8192 }, models: [] })
  assert.ok(has(lin, 'ldd'))
  assert.ok(!has(lin, 'PowerShell'))
})

test('a CPU fallback on linux suggests the accelerator flag', () => {
  const steps = diagnoseNextSteps({ platform: 'linux', hardware: { backend: 'cpu', vramMiB: 8192 }, models: [{ running: true }] })
  assert.ok(has(steps, 'backend'))
  // macOS has no discrete GPU to switch to; the advice would be noise there.
  const mac = diagnoseNextSteps({ platform: 'darwin', hardware: { backend: 'cpu', vramMiB: 8192 }, models: [{ running: true }] })
  assert.ok(!has(mac, 'cuda'))
})

test('stopped models and a tiny budget each get one line', () => {
  const steps = diagnoseNextSteps({ hardware: { backend: 'vulkan', vramMiB: 1500 }, models: [{ running: false }, { running: false }] })
  assert.ok(has(steps, '2 个模型都停着'))
  const one = diagnoseNextSteps({ hardware: { backend: 'vulkan', vramMiB: 8192 }, models: [{ running: false }] })
  assert.ok(has(one, '唯一的模型正停着'), 'a single model should not be counted as "1 个模型都停着"')
  assert.ok(has(steps, '8192'))
})

test('a healthy install says so instead of inventing work', () => {
  const steps = diagnoseNextSteps({ hardware: { backend: 'vulkan', vramMiB: 8192 }, models: [{ running: true }], provider: { ok: true } })
  assert.deepEqual(steps, ['没有发现明显问题：如果只是回答慢，把这份报告连同输入/输出 tok/s 一起贴出来'])
})

test('a provider failure is spelled out with its reason', () => {
  const steps = diagnoseNextSteps({ hardware: { backend: 'vulkan', vramMiB: 8192 }, models: [{ running: true }], provider: { ok: false, error: '没有 llm-pi-ai 行' } })
  assert.ok(has(steps, '没有 llm-pi-ai 行'))
})