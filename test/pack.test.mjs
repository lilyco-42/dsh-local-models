import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { verifyPack } from '../tools/check-pack.mjs'

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..')

test('a shipped tarball carries the installer and the CLI tools', () => {
  const files = [
    'index.js', 'client.js', 'gguf.js', 'cordis.patch.yml', 'install.sh', 'icon.svg',
    'locale/zh.json', 'locale/en.json', 'tools/connect-relay.mjs', 'tools/check-assets.mjs', 'tools/serve-sale.mjs',
  ]
  assert.equal(verifyPack(files).ok, true)
})

test('a tarball missing the installer is rejected', () => {
  const report = verifyPack(['index.js', 'client.js'], ['index.js', 'install.sh'])
  assert.equal(report.ok, false)
  assert.deepEqual(report.missing, ['install.sh'])
})

test('model weights and store sandboxes never reach the tarball', () => {
  const report = verifyPack(['index.js'], ['index.js'], [/\.gguf$/i, /sale-home-/, /cordis\.patch\.yml\.bak/])
  const leaky = verifyPack(['index.js', 'models/Qwen3-4B.gguf', 'cordis.patch.yml.bak-relay-20261209', 'sale-home-abc/models.json'], ['index.js'])
  assert.equal(report.ok, true)
  assert.equal(leaky.ok, false)
  assert.equal(leaky.leaked.length, 3)
})

test('the real package.json file list matches the required set', async () => {
  const { readFile } = await import('node:fs/promises')
  const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
  for (const one of ['index.js', 'client.js', 'install.sh', 'tools']) {
    assert.equal(pkg.files.includes(one), true, 'package.json files 缺 ' + one)
  }
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/)
})