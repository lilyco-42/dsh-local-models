import test from 'node:test'
import assert from 'node:assert/strict'
import { rotateMirrors, enoughDisk, formatAttempts } from '../index.js'

const M = ['https://hf-mirror.com/a', 'https://modelscope.cn/a', 'https://huggingface.co/a']

test('rotation starts at the requested mirror and keeps the rest in order', () => {
  assert.deepEqual(rotateMirrors(M, 1), [M[1], M[2], M[0]])
  assert.deepEqual(rotateMirrors(M, 0), M)
  // An out-of-range index wraps instead of dropping mirrors.
  assert.deepEqual(rotateMirrors(M, 4), [M[1], M[2], M[0]])
  assert.deepEqual(rotateMirrors([], 3), [])
})

test('the disk needs 10% headroom', () => {
  assert.equal(enoughDisk(1000, 1000), false)
  assert.equal(enoughDisk(1100, 1000), true)
  assert.equal(enoughDisk(1101, 1000), true)
  // An unknown size must not block a download.
  assert.equal(enoughDisk(1, 0), true)
})

test('attempts name the host that failed, newest last', () => {
  const line = formatAttempts([
    { url: M[0], error: 'HTTP 403' },
    { url: M[1], error: 'timeout' },
    { url: M[2], error: '体积不符：期望 100，实得 20' },
    { url: 'not a url', error: 'boom' },
  ])
  assert.ok(line.includes('huggingface.co → 体积不符'))
  assert.ok(!line.includes('hf-mirror.com'), 'only the newest three are shown')
  assert.ok(line.includes('boom'))
  assert.equal(formatAttempts([]), '')
})