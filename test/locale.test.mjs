import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// client.js is a browser bundle: it hands its module to `window.__ModuleLoader__`.
// Evaluating it in a sandbox is the only way to test the locale plumbing without
// booting the whole host. Registering nothing (no `locale` service) must still
// give a usable panel — that is the compatibility promise this file guards.
const code = readFileSync(new URL('../client.js', import.meta.url), 'utf8')

const CJK = /[\u4e00-\u9fff]/

function load(lang) {
  let payload = null
  const window = { __ModuleLoader__: { load(one) { payload = one } } }
  new Function('window', code)(window)
  const React = {
    createElement() { return null },
    useState() { return [null, () => {}] },
    useEffect() {},
    useMemo(fn) { return fn() },
    useCallback(fn) { return fn },
    useRef(value) { return { current: value } },
    Fragment: 'fragment',
  }
  const module = payload.factory((name) => (name === 'react' ? React : {}))
  const dictionaries = {}
  const labels = []
  const ctx = {
    effect(fn) { const out = fn(); return typeof out === 'function' ? out : undefined },
    inject() {},
    slots: {
      // The host runs the callback when the slot exists; do the same so the
      // registration (and its label) actually happens.
      inject(slot, fn) { if (typeof fn === 'function') fn() },
      register(options) { if (options && options.label) labels.push(options.label); return () => {} },
    },
  }
  if (lang) {
    ctx.locale = {
      register(ns, dicts) { dictionaries[ns] = dicts; return () => {} },
      bind(ns) { return (key) => (dictionaries[ns] || {})[lang]?.[key] },
    }
  }
  module.apply(ctx)
  return { module, dictionaries, labels, ctx }
}

test('zh and en dictionaries cover exactly the same keys', () => {
  const { dictionaries } = load('en')
  const zh = Object.keys(dictionaries['local-models'].zh).sort()
  const en = Object.keys(dictionaries['local-models'].en).sort()
  assert.deepEqual(en, zh)
  assert.ok(zh.length >= 12, 'expected the panel chrome plus start hints, got ' + zh.length)
})

test('no English string contains Chinese characters', () => {
  const { dictionaries } = load('en')
  for (const [key, value] of Object.entries(dictionaries['local-models'].en)) {
    assert.ok(!CJK.test(value), key + ' still has Chinese: ' + value)
  }
})

test('the panel label follows the host locale', () => {
  const english = load('en')
  assert.deepEqual(english.labels, ['Local models'])
  const chinese = load('zh')
  assert.deepEqual(chinese.labels, ['本地模型'])
})

test('without a locale service the panel keeps its Chinese label', () => {
  const bare = load(null)
  assert.deepEqual(bare.labels, ['本地模型'])
  assert.equal(bare.module.inject.includes('locale'), true)
})

test('every t(key) used in client.js exists in both dictionaries', () => {
  const { dictionaries } = load('en')
  const used = new Set()
  const pattern = /\bt\(\s*'([a-z][\w.]*)'/g
  let hit
  while ((hit = pattern.exec(code)) !== null) used.add(hit[1])
  assert.ok(used.size > 20, 'expected t() to be used widely, saw ' + used.size)
  const zh = dictionaries['local-models'].zh
  const en = dictionaries['local-models'].en
  for (const key of used) {
    // `t('catalog.tag.' + tag)` builds its key at runtime: the prefix cannot be
    // looked up itself, so the promise is that the family is not empty.
    if (key.endsWith('.')) {
      assert.ok(Object.keys(zh).some((one) => one.startsWith(key)), 'zh has no ' + key + '* key')
      assert.ok(Object.keys(en).some((one) => one.startsWith(key)), 'en has no ' + key + '* key')
      continue
    }
    assert.ok(key in zh, 'zh is missing ' + key)
    assert.ok(key in en, 'en is missing ' + key)
  }
})

test('a translation keeps the placeholders of its Chinese source', () => {
  const { dictionaries } = load('en')
  const zh = dictionaries['local-models'].zh
  const en = dictionaries['local-models'].en
  const names = (text) => (String(text).match(/\{(\w+)\}/g) || []).sort().join(',')
  for (const key of Object.keys(zh)) {
    assert.equal(names(en[key]), names(zh[key]), key + ' lost a placeholder')
  }
})
