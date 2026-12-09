import test from 'node:test'
import assert from 'node:assert/strict'
const repo = new URL('..', import.meta.url).pathname
const { ledgerSegmentsToDelete } = await import('file://' + repo + 'index.js')

const segment = (i) => `sale-ledger-202601${String(i).padStart(2, '0')}-000000.jsonl`
const names = (n) => Array.from({ length: n }, (_, i) => segment(i + 1))

test('nothing is deleted while we are inside the retention window', () => {
  assert.deepEqual(ledgerSegmentsToDelete(['sale-ledger.jsonl', ...names(5)], 12), [])
})

test('the oldest segments go first', () => {
  const deleted = ledgerSegmentsToDelete([...names(15), 'sale-ledger.jsonl'], 12)
  assert.deepEqual(deleted, [segment(3), segment(2), segment(1)])
})

test('the live file and unrelated files are never candidates', () => {
  const deleted = ledgerSegmentsToDelete(['sale-ledger.jsonl', 'models.json', 'sale-ledger-notes.txt', ...names(14)], 12)
  assert.equal(deleted.includes('sale-ledger.jsonl'), false)
  assert.equal(deleted.includes('models.json'), false)
  assert.equal(deleted.includes('sale-ledger-notes.txt'), false)
  assert.equal(deleted.length, 2)
})