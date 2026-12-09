#!/usr/bin/env node
// Print, for every platform we support, which asset the installer would pick
// out of a real llama.cpp release. Run this before bumping RUNTIME_BUILD: a
// renamed asset means every new install fails at the download step, and CI
// never touches the network.
//
//   node tools/check-assets.mjs            # built-in default build
//   node tools/check-assets.mjs --build b13070 --json
import { runtimeAssetName, runtimeAssetPattern } from '../index.js'

const args = process.argv.slice(2)
const argOf = (flag, fallback) => {
  const at = args.indexOf(flag)
  return at >= 0 && args[at + 1] ? args[at + 1] : fallback
}
const build = argOf('--build', '')
const asJson = args.includes('--json')
const repo = 'ggml-org/llama.cpp'

const cases = [
  ['linux', 'x64', 'vulkan'],
  ['linux', 'x64', 'cuda'],
  ['linux', 'x64', 'rocm'],
  ['linux', 'x64', 'cpu'],
  ['linux', 'arm64', 'cpu'],
  ['darwin', 'arm64', 'metal'],
  ['darwin', 'x64', 'metal'],
  ['win32', 'x64', 'vulkan'],
  ['win32', 'x64', 'cuda'],
  ['win32', 'x64', 'cpu'],
  ['win32', 'arm64', 'cpu'],
]

const tag = build || (await import('../index.js')).RUNTIME_BUILD
const res = await fetch(`https://api.github.com/repos/${repo}/releases/tags/${tag}`, {
  headers: { accept: 'application/vnd.github+json', 'user-agent': 'dsh-local-models-check-assets' },
})
if (!res.ok) {
  console.error(`release ${tag} 读不到：HTTP ${res.status}`)
  process.exit(1)
}
const release = await res.json()
const names = (release.assets ?? []).map((asset) => String(asset.name))
const rows = cases.map(([platform, arch, backend]) => {
  const pattern = runtimeAssetPattern(platform, arch, backend)
  const hits = pattern ? names.filter((name) => pattern.test(name) && !/(^|[-/])cudart-/.test(name)) : []
  return { platform, arch, backend, asset: hits.sort()[0] ?? '', expected: runtimeAssetName(tag, platform, arch, backend) }
})

if (asJson) {
  console.log(JSON.stringify({ tag, rows }, null, 2))
} else {
  for (const row of rows) {
    console.log(`${row.platform}/${row.arch}/${row.backend}`.padEnd(22), row.asset || 'MISSING')
  }
  const missing = rows.filter((row) => !row.asset)
  console.log(missing.length ? `\n${missing.length} 个组合没有资产` : '\n全部组合都有资产')
  process.exit(missing.length ? 1 : 0)
}