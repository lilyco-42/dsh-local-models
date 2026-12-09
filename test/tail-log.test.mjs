import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tailLog } from '../index.js';

const dir = mkdtempSync(join(process.cwd(), 'test-tail-'));

test('tailLog keeps the last N lines', async () => {
  const file = join(dir, 'a.log');
  writeFileSync(file, Array.from({ length: 100 }, (_, i) => 'line ' + i).join('\n'));
  const tail = await tailLog(file, 5);
  assert.deepEqual(tail.split('\n'), ['line 95', 'line 96', 'line 97', 'line 98', 'line 99']);
});

test('tailLog caps bytes so a week-old log is still pasteable', async () => {
  const file = join(dir, 'b.log');
  writeFileSync(file, 'x'.repeat(4096) + '\nTAIL-MARKER\n');
  const tail = await tailLog(file, 10, 64);
  assert.ok(tail.length <= 80, 'tail is ' + tail.length + ' bytes');
  assert.ok(tail.endsWith('TAIL-MARKER\n'));
});

test('a missing log is empty, not a thrown error', async () => {
  assert.equal(await tailLog(join(dir, 'nope.log')), '');
});