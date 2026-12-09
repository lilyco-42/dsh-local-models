#!/usr/bin/env node
// A tarball is how most people will meet this plugin, and npm silently drops
// anything not named in package.json files. Two shipped things have already
// gone missing that way (the installer, the relay CLI), so this checks the
// list instead of trusting it.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const REQUIRED = [
  'index.js',
  'client.js',
  'gguf.js',
  'cordis.patch.yml',
  'install.sh',
  'icon.svg',
  'locale/zh.json',
  'locale/en.json',
  'tools/connect-relay.mjs',
  'tools/serve-sale.mjs',
  'tools/check-assets.mjs',
]

const FORBIDDEN = [/\.gguf$/i, /\.log$/i, /sale-home-/, /test-home/, /node_modules/, /\.bak-/, /cordis\.patch\.yml\.bak/]

export function verifyPack(files, required = REQUIRED, forbidden = FORBIDDEN) {
  const missing = required.filter((one) => !files.includes(one))
  const leaked = files.filter((one) => forbidden.some((rule) => rule.test(one)))
  return { ok: missing.length === 0 && leaked.length === 0, missing, leaked, count: files.length }
}

export function packFiles(cwd = process.cwd()) {
  const raw = execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd, encoding: 'utf8' })
  const parsed = JSON.parse(raw)
  // npm returns either an array of entries or an object keyed by name,
  // depending on the version; both shapes carry a files list.
  const first = Array.isArray(parsed) ? parsed[0] : Object.values(parsed)[0]
  const entry = first ?? {}
  return (entry?.files ?? []).map((file) => file.path)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..')
  const report = verifyPack(packFiles(root))
  if (!report.ok) {
    if (report.missing.length) console.error('缺少：' + report.missing.join(', '))
    if (report.leaked.length) console.error('不该打包：' + report.leaked.join(', '))
    process.exit(1)
  }
  console.log('打包内容完整：' + report.count + ' 个文件')
}