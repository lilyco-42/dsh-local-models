import assert from 'node:assert/strict'
import test from 'node:test'

const repo = new URL('..', import.meta.url).pathname
const { pickRuntimeAsset, pickRuntimeAssetInfo, runtimeAssetName, runtimeAssetPattern } = await import('file://' + repo + '/index.js')

const BUILD = 'b13070'

test('linux names', () => {
  assert.equal(runtimeAssetName(BUILD, 'linux', 'x64', 'cpu'), 'llama-b13070-bin-ubuntu-x64.tar.gz')
  assert.equal(runtimeAssetName(BUILD, 'linux', 'x64', 'vulkan'), 'llama-b13070-bin-ubuntu-vulkan-x64.tar.gz')
  assert.equal(runtimeAssetName(BUILD, 'linux', 'arm64', 'vulkan'), 'llama-b13070-bin-ubuntu-arm64.tar.gz')
  // cuda / rocm embed the toolchain version: only the release API can name them
  assert.equal(runtimeAssetName(BUILD, 'linux', 'x64', 'cuda'), null)
  assert.equal(runtimeAssetName(BUILD, 'linux', 'x64', 'rocm'), null)
})

test('macOS is always metal', () => {
  assert.equal(runtimeAssetName(BUILD, 'darwin', 'arm64', 'auto'), 'llama-b13070-bin-macos-arm64.tar.gz')
  assert.equal(runtimeAssetName(BUILD, 'darwin', 'x64', 'cpu'), 'llama-b13070-bin-macos-x64.tar.gz')
  assert.match('llama-b13070-bin-macos-arm64.tar.gz', runtimeAssetPattern('darwin', 'arm64', 'cpu'))
})

test('windows names', () => {
  assert.equal(runtimeAssetName(BUILD, 'win32', 'x64', 'vulkan'), 'llama-b13070-bin-win-vulkan-x64.zip')
  assert.equal(runtimeAssetName(BUILD, 'win32', 'x64', 'cpu'), 'llama-b13070-bin-win-cpu-x64.zip')
  assert.equal(runtimeAssetName(BUILD, 'win32', 'arm64', 'cpu'), 'llama-b13070-bin-win-cpu-arm64.zip')
  assert.equal(runtimeAssetName(BUILD, 'win32', 'x64', 'cuda'), null)
})

test('patterns match the real release asset names', () => {
  const real = [
    'llama-b13070-bin-ubuntu-vulkan-x64.tar.gz',
    'llama-b13070-bin-ubuntu-cuda-12.4-x64.tar.gz',
    'llama-b13070-bin-ubuntu-rocm-6.2-x64.tar.gz',
    'llama-b13070-bin-ubuntu-x64.tar.gz',
    'llama-b13070-bin-macos-arm64.tar.gz',
    'llama-b13070-bin-win-vulkan-x64.zip',
  ]
  const hits = (platform, arch, backend) => real.filter((name) => runtimeAssetPattern(platform, arch, backend).test(name))
  assert.deepEqual(hits('linux', 'x64', 'vulkan'), ['llama-b13070-bin-ubuntu-vulkan-x64.tar.gz'])
  assert.deepEqual(hits('linux', 'x64', 'cuda'), ['llama-b13070-bin-ubuntu-cuda-12.4-x64.tar.gz'])
  assert.deepEqual(hits('linux', 'x64', 'rocm'), ['llama-b13070-bin-ubuntu-rocm-6.2-x64.tar.gz'])
  assert.deepEqual(hits('linux', 'x64', 'cpu'), ['llama-b13070-bin-ubuntu-x64.tar.gz'])
  assert.deepEqual(hits('darwin', 'arm64', 'metal'), ['llama-b13070-bin-macos-arm64.tar.gz'])
  assert.deepEqual(hits('win32', 'x64', 'vulkan'), ['llama-b13070-bin-win-vulkan-x64.zip'])
})

// The real b13070 release ships both `cudart-…` and `llama-…` for CUDA, and
// sorting alphabetically prefers the runtime-only bundle.
const RELEASE = [
  'cudart-llama-b13070-bin-ubuntu-cuda-12.8-x64.tar.gz',
  'llama-b13070-bin-ubuntu-cuda-12.4-x64.tar.gz',
  'llama-b13070-bin-ubuntu-cuda-12.8-x64.tar.gz',
  'llama-b13070-bin-ubuntu-vulkan-x64.tar.gz',
  'llama-b13070-bin-ubuntu-x64.tar.gz',
  'llama-b13070-bin-win-cuda-12.4-x64.zip',
  'cudart-llama-bin-win-cuda-12.4-x64.zip',
]

test('the CUDA cudart bundle is never picked as the runtime', () => {
  const linux = pickRuntimeAsset(RELEASE, runtimeAssetPattern('linux', 'x64', 'cuda'))
  assert.deepEqual(linux, [
    'llama-b13070-bin-ubuntu-cuda-12.4-x64.tar.gz',
    'llama-b13070-bin-ubuntu-cuda-12.8-x64.tar.gz',
  ])
  const win = pickRuntimeAsset(RELEASE, runtimeAssetPattern('win32', 'x64', 'cuda'))
  assert.deepEqual(win, ['llama-b13070-bin-win-cuda-12.4-x64.zip'])
})

test('a name that only matches cudart leaves nothing to pick', () => {
  const only = ['cudart-llama-b13070-bin-ubuntu-cuda-12.8-x64.tar.gz']
  assert.deepEqual(pickRuntimeAsset(only, runtimeAssetPattern('linux', 'x64', 'cuda')), [])
})

test('unsupported platform is a null pattern, not a crash', () => {
  assert.equal(runtimeAssetPattern('freebsd', 'x64', 'cpu'), null)
  assert.equal(runtimeAssetName(BUILD, 'freebsd', 'x64', 'cpu'), null)
})
test('the download URL comes from the release asset, not from a string', () => {
  const assets = [
    { name: 'cudart-llama-b13070-bin-ubuntu-cuda-12.8-x64.tar.gz', browser_download_url: 'https://example.invalid/cudart', size: 1 },
    { name: 'llama-b13070-bin-ubuntu-vulkan-x64.tar.gz', browser_download_url: 'https://example.invalid/llama', size: 2 },
  ]
  const hit = pickRuntimeAssetInfo(assets, runtimeAssetPattern('linux', 'x64', 'vulkan'))
  assert.deepEqual(hit, { name: 'llama-b13070-bin-ubuntu-vulkan-x64.tar.gz', url: 'https://example.invalid/llama' })
})

test('an asset without a URL still yields its name, so the proxies can try', () => {
  const hit = pickRuntimeAssetInfo([{ name: 'llama-b13070-bin-ubuntu-x64.tar.gz' }], runtimeAssetPattern('linux', 'x64', 'cpu'))
  assert.equal(hit.name, 'llama-b13070-bin-ubuntu-x64.tar.gz')
  assert.equal(hit.url, '')
})

test('nothing matched means null, not an asset named undefined', () => {
  assert.equal(pickRuntimeAssetInfo([{ name: 'something-else.zip' }], runtimeAssetPattern('linux', 'x64', 'vulkan')), null)
  assert.equal(pickRuntimeAssetInfo([], /x/), null)
})
