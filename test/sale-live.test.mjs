import test from 'node:test'
import assert from 'node:assert/strict'
import { saleLiveSeries } from '../index.js'

const at = (sec) => sec * 1000

test('fills a full window, oldest first, with empty seconds as zero', () => {
  const buckets = new Map([[100, { calls: 2, credits: 0.5 }]])
  const series = saleLiveSeries(buckets, at(102), 5)
  assert.equal(series.length, 5)
  assert.deepEqual(series.map((one) => one.sec), [98, 99, 100, 101, 102])
  assert.deepEqual(series.map((one) => one.calls), [0, 0, 2, 0, 0])
  assert.equal(series[2].credits, 0.5)
})

test('a missing map is an empty window, not a crash', () => {
  assert.deepEqual(saleLiveSeries(null, at(10), 3).map((one) => one.calls), [0, 0, 0])
})

test('seconds is clamped so a caller cannot ask for a year', () => {
  // 0 is "use the default", not "one bucket": the panel sends nothing when it
  // does not care, and it should get a minute rather than a single pixel.
  assert.equal(saleLiveSeries(new Map(), at(10), 0).length, 60)
  assert.equal(saleLiveSeries(new Map(), at(10), 100000).length, 600)
})

test('buckets outside the window are ignored', () => {
  const buckets = new Map([[1, { calls: 9, credits: 1 }]])
  assert.equal(saleLiveSeries(buckets, at(100), 10).reduce((sum, one) => sum + one.calls, 0), 0)
})