import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawn } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply } from '../index.js'

// The reclaim pass exists for servers a dead host left behind. A CLI (or a
// second window) running the same plugin must not be treated as that dead
// host: it looks identical from the outside, and killing its model takes the
// shop offline for no reason. ownerPid is the difference.

const sleeper = () => {
  const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 120000)'], { stdio: 'ignore' })
  return child
}

const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

const setup = (model) => {
  const home = mkdtempSync(join(tmpdir(), 'reclaim-'))
  mkdirSync(join(home, 'local-models'), { recursive: true })
  writeFileSync(join(home, 'local-models', 'models.json'), JSON.stringify({ models: [model] }))
  return home
}

const runApply = async (home) => {
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = home
  const cleanups = []
  const ctx = {
    effect: (fn) => {
      const done = fn()
      if (typeof done === 'function') cleanups.push(done)
    },
    webServer: { register: () => () => {} },
    get: () => null,
    logger: { info: () => {}, warn: () => {} },
  }
  apply(ctx, { modelsDir: 'local-models', portStart: 8200 })
  await new Promise((one) => setTimeout(one, 1200))
  for (const done of cleanups) done()
  if (previous === undefined) delete process.env.DSH_HOME
  else process.env.DSH_HOME = previous
  return JSON.parse(readFileSync(join(home, 'local-models', 'models.json'), 'utf8'))
}

test('a live owner keeps its model record', async () => {
  const owner = sleeper()
  const server = sleeper()
  const home = setup({
    id: 'm_probe',
    name: 'probe.gguf',
    path: '/nonexistent/probe.gguf',
    port: 8299,
    runtime: { pid: server.pid, port: 8299, ownerPid: owner.pid },
  })
  try {
    const after = await runApply(home)
    assert.equal(after.models[0].runtime?.ownerPid, owner.pid)
    assert.ok(alive(server.pid), 'the other instance is still serving')
  } finally {
    process.kill(owner.pid)
    if (alive(server.pid)) process.kill(server.pid)
    rmSync(home, { recursive: true, force: true })
  }
})

test('a dead owner leaves an orphan that gets cleared', async () => {
  const owner = sleeper()
  const server = sleeper()
  const ownerPid = owner.pid
  process.kill(ownerPid)
  await new Promise((one) => setTimeout(one, 200))
  const home = setup({
    id: 'm_orphan',
    name: 'probe.gguf',
    path: '/nonexistent/probe.gguf',
    port: 8298,
    runtime: { pid: server.pid, port: 8298, ownerPid },
  })
  try {
    const after = await runApply(home)
    assert.equal(after.models[0].runtime, undefined)
  } finally {
    if (alive(server.pid)) process.kill(server.pid)
    rmSync(home, { recursive: true, force: true })
  }
})