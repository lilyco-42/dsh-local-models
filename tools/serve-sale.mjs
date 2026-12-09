#!/usr/bin/env node
/**
 * Headless sale node.
 *
 * The sale proxy normally lives inside the DSH desktop app: the panel enables it
 * and the app's process keeps it alive. A shop should not depend on a GUI window
 * being open, so this runs the same plugin code with the smallest host it needs —
 * no slots, no panel, no browser — and prints the URLs a customer can use.
 *
 *   node tools/serve-sale.mjs --port 8890 --store ~/.dsh/local-models \
 *        --server-exe /opt/llama.cpp/llama-server --enable
 *
 * Everything the plugin writes stays in DSH_HOME, so this can share a store with
 * the desktop app as long as only one of them runs at a time.
 */
import { EventEmitter } from 'node:events'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const { apply } = await import(join(here, '..', 'index.js'))

const argv = process.argv.slice(2)
const flag = (name, fallback = '') => {
  const at = argv.indexOf('--' + name)
  if (at < 0) return fallback
  const next = argv[at + 1]
  return next && !next.startsWith('--') ? next : 'true'
}
const has = (name) => argv.includes('--' + name)

if (has('help') || has('h')) {
  console.log([
    'node tools/serve-sale.mjs [options]',
    '',
    '  --port 8890            sale port (0.0.0.0)',
    '  --store <dir>          model directory, default $DSH_HOME/local-models',
    '  --server-exe <path>    llama-server binary (else auto-discovered)',
    '  --enable               turn the sale proxy on in the store and keep it on',
    '  --disable              turn it off and exit',
    '  --ensure-runtime       install llama-server into the store when none is found',
    '  --download <alias>     fetch a model from the built-in catalog (see --list-models)',
    '  --start <id|alias>     start this model before serving',
    '  --buy                  open self-service buying at /buy (plans below)',
    '  --buy-note <text>      where to send the money, shown on /buy and the landing page',
    '  --plans <a:b,c:d>      credits:yuan per plan, default 10:1,50:5,200:20',
    '  --notify <url>         POST new orders here (ntfy.sh, Bark, your own hook)',
    '  --notify-format <f>    json (default) or text',
    '  --notify-test          send one sample message after saving the url',
    '  --trial                allow strangers to claim one trial key (POST /v1/trial)',
    '  --trial-credits <n>    credits per trial key, default 0.5',
    '  --trial-daily <n>      daily quota per trial key, default 0.1',
    '  --trial-rpm <n>        requests per minute per trial key, default 5',
    '  --key <label>          issue a key with this label and print it once',
    '  --credits <n>          balance for --key, default 0 (unmetered)',
    '  --allow <patterns>     model whitelist for --key, comma separated',
    '  --public-url <url>     the address customers should use, e.g. https://api.example.com/v1',
    '  --tls-cert <pem>       serve HTTPS with this certificate',
    '  --tls-key <pem>        and this private key',
    '  --orders               list recent orders as JSON and exit',
    '  --confirm <order id>   mark an order paid (the customer then reads the key at /v1/buy)',
    '  --cancel <order id>    cancel an unpaid order',
    '  --digest <HH:MM>       push the daily brief to --notify at that local time',
    '  --digest-now           send the brief right now and exit',
    '  --smoke                run one real call end to end and print every step',
    '  --print                print the sale state as JSON and exit',
  ].join('\n'))
  process.exit(0)
}

// The plugin resolves its store as $DSH_HOME/<modelsDir>, so an absolute
// --store is expressed as its parent plus its own name.
const cfg = {
  salePort: Number(flag('port', '8890')) || 8890,
  serverExe: flag('server-exe'),
  saleTlsCert: flag('tls-cert'),
  saleTlsKey: flag('tls-key'),
  // What the customer should paste into their client. A headless node behind a
  // reverse proxy has no way to guess it, and a hand-out that says 127.0.0.1
  // is worse than no hand-out at all.
  salePublicUrl: flag('public-url'),
  // A shop that advertises a trial but no way to buy has a dead end in the
  // middle: the customer runs out of credits and has nobody to pay.
  saleBuy: has('buy'),
  saleBuyNote: flag('buy-note'),
  saleBuyPlans: flag('plans')
    ? flag('plans').split(',').map((piece) => {
      const [credits, yuan] = piece.split(':').map((one) => Number(String(one).trim()))
      return { credits, yuan }
    }).filter((one) => Number.isFinite(one.credits) && Number.isFinite(one.yuan) && one.credits > 0 && one.yuan > 0)
    : undefined,
}
if (flag('store')) {
  const store = resolve(flag('store'))
  process.env.DSH_HOME = dirname(store)
  cfg.modelsDir = store.slice(dirname(store).length + 1)
}

const disposers = []
let handle = null
const ctx = {
  effect: (fn) => { const off = fn(); if (typeof off === 'function') disposers.push(off) },
  webServer: { register: (route) => { handle = route.handler; return () => {} } },
  // No config editor and no credentials service outside the app: the relay tab
  // is the only thing that needs them, and a sale node has no panel to show it.
  get: () => null,
  // Logs go to stderr so stdout stays pure JSON: `--orders | jq` and
  // `--print` are how a seller scripts this node.
  logger: { info: (msg) => console.error('[local-models]', msg), warn: (msg) => console.error('[local-models]', msg) },
}

const ask = (body) => new Promise((resolve) => {
  const req = new EventEmitter()
  req.url = '/local-models/api'
  req.method = 'POST'
  req.headers = { 'x-local-models': '1', 'content-type': 'application/json', origin: 'http://127.0.0.1' }
  req.socket = { remoteAddress: '127.0.0.1' }
  const res = { writeHead: () => {}, setHeader: () => {}, end: (text) => resolve(JSON.parse(text)) }
  handle(req, res)
  req.emit('data', Buffer.from(JSON.stringify(body)))
  req.emit('end')
})

apply(ctx, cfg)
await new Promise((one) => setTimeout(one, 300))

if (has('disable')) {
  const off = await ask({ op: 'saleEnable', enable: false })
  console.log('sale disabled:', JSON.stringify(off.ok))
  process.exit(0)
}
// Seller chores over SSH, with no HTTP admin surface: the shop speaks OpenAI
// to strangers, and the person who owns the box uses the CLI. Confirming here
// is what turns a pending order into a key the customer can pick up at /v1/buy.
const chore = has('orders') ? 'orders' : flag('confirm') ? 'confirm' : flag('cancel') ? 'cancel' : ''
if (chore) {
  if (chore === 'orders') {
    const list = (await ask({ op: 'saleOrders' })).orders ?? []
    console.log(JSON.stringify({ count: list.length, orders: list }, null, 2))
  } else {
    const id = flag(chore)
    const done = await ask({ op: chore === 'confirm' ? 'saleOrderConfirm' : 'saleOrderCancel', id })
    if (!done.ok) {
      console.error(chore + ' failed:', done.error ?? 'unknown error')
      process.exit(1)
    }
    console.log(chore, JSON.stringify(done.order ?? {}), '→ the customer picks the key up at /v1/buy')
  }
  process.exit(0)
}

const sleep = (ms) => new Promise((one) => setTimeout(one, ms))

// A fresh seller has neither a llama-server nor a model. Both are jobs the panel
// would run with progress bars; a headless node waits for them the boring way.
// 'done' | 'failed' | 'cancelled' are the terminal states the plugin reports.
const waitJob = async (read, timeoutMs = 1800000) => {
  const started = Date.now()
  for (;;) {
    const job = await read()
    if (!job || ['done', 'failed', 'cancelled', 'error'].includes(String(job.state))) return job
    if (Date.now() - started > timeoutMs) return { ...job, state: 'failed', error: 'timed out waiting for the job' }
    await sleep(1000)
  }
}

// One command from an empty machine to a shop that answers: install the runtime,
// fetch a model, then serve. Each piece is idempotent, so re-running skips what
// is already there instead of downloading 400 MB again.
if (has('ensure-runtime')) {
  const before = await ask({ op: 'status' })
  if (before.serverExeFound) {
    console.error('llama-server already present:', before.serverExe)
  } else {
    const kick = await ask({ op: 'installRuntime' })
    if (!kick.ok) {
      console.error('could not start the runtime download:', kick.error ?? 'unknown error')
      process.exit(1)
    }
    const done = await waitJob(async () => (await ask({ op: 'status' })).runtime)
    if (done?.state !== 'done') {
      console.error('runtime install failed:', done?.error ?? done?.state ?? 'unknown')
      process.exit(1)
    }
    console.error('llama-server installed:', done.path, done.version ?? '')
  }
}

if (flag('download')) {
  const alias = flag('download')
  const kick = await ask({ op: 'download', alias })
  if (!kick.ok) {
    console.error('could not start the download:', kick.error ?? 'unknown error')
    process.exit(1)
  }
  const done = await waitJob(async () => {
    const view = await ask({ op: 'catalog' })
    const entry = (view.entries ?? []).find((one) => one.alias === alias)
    // `downloaded` flips once the file is on disk and registered; progress alone
    // says nothing about the store entry existing.
    if (entry?.downloaded) return { state: 'done', path: entry.path ?? '' }
    return entry?.progress ?? { state: 'downloading' }
  })
  if (done?.state !== 'done') {
    console.error('download failed:', done?.error ?? done?.state ?? 'unknown')
    process.exit(1)
  }
  console.error('model ready:', alias)
}
if (has('enable')) {
  const on = await ask({ op: 'saleEnable', enable: true })
  if (!on.ok) {
    console.error('could not enable the sale proxy:', on.error ?? on.message ?? 'unknown error')
    process.exit(1)
  }
  await new Promise((one) => setTimeout(one, 200))
}
if (flag('start')) {
  // Accept the catalog alias too: after --download qwen3-0.6b the id is a uuid
  // nobody can type, and asking the user to copy it out of models.json is a
  // step that exists only because the CLI was lazy.
  const wanted = flag('start')
  const models = (await ask({ op: 'list' })).models ?? []
  let id = wanted
  if (!models.some((one) => one.id === wanted)) {
    const entry = ((await ask({ op: 'catalog' })).entries ?? []).find((one) => one.alias === wanted)
    const base = entry ? String(entry.file).split('/').pop() : ''
    const hit = base ? models.find((one) => String(one.path).endsWith(base)) : null
    if (hit) id = hit.id
  }
  const started = await ask({ op: 'start', id })
  console.log('start', started.ok ? started.endpoint ?? 'ok' : started.error ?? 'failed', models.some((one) => one.id === id) ? '' : '(not in this store)')
}
if (has('trial')) {
  // Strangers need a door: without this the landing page shows a trial offer
  // that answers 403 trial_disabled, which is worse than not offering it.
  const set = await ask({
    op: 'saleTrialSet',
    enabled: true,
    credits: flag('trial-credits') || undefined,
    dailyQuota: flag('trial-daily') || undefined,
    rpm: flag('trial-rpm') || undefined,
  })
  if (!set.ok) {
    console.error('could not enable the trial offer:', set.error ?? 'unknown error')
    process.exit(1)
  }
  console.log('trial', JSON.stringify(set.trial ?? {}))
}
if (flag('key')) {
  const made = await ask({
    op: 'saleKeyCreate',
    label: flag('key'),
    credits: flag('credits') ? Number(flag('credits')) : 0,
    rpm: 0,
    models: (flag('allow') || '').split(',').map((one) => one.trim()).filter(Boolean),
  })
  if (!made.ok) {
    console.error('could not issue a key:', made.error ?? 'unknown error')
    process.exit(1)
  }
  console.log('key (shown once):', made.key)
}

// The seller's phone, not this terminal, is where new orders should land.
if (has('notify') || flag('notify-format') || has('notify-test')) {
  const saved = await ask({
    op: 'saleNotifySet',
    url: flag('notify') ?? '',
    format: flag('notify-format') ?? 'json',
    test: has('notify-test'),
  })
  if (!saved.ok) {
    console.error('could not save the webhook:', saved.error ?? 'unknown error')
    process.exit(1)
  }
  console.error('webhook:', saved.notify?.url || '(off)', 'format', saved.notify?.format)
  if (has('notify-test')) {
    const last = saved.sample ?? saved.notify?.last
    if (last?.ok) console.error('test notification sent: HTTP', last.status, last.ms + 'ms')
    else console.error('test notification failed:', last?.error ?? 'no error text')
    if (!last?.ok) process.exit(2)
  }
}

// A seller who never opens the panel still wants the day's numbers; the digest
// rides the order webhook so there is one URL to keep alive.
if (flag('digest')) {
  const saved = await ask({ op: 'saleDigestSet', at: flag('digest') })
  if (!saved.ok) {
    console.error('digest failed:', saved.error ?? 'unknown error')
    process.exit(1)
  }
  console.log('daily digest at', saved.digest.at)
  process.exit(0)
}
if (has('digest-now')) {
  const sent = await ask({ op: 'saleDigestNow' })
  const result = sent.sent ?? {}
  console.log(JSON.stringify({ ok: Boolean(result.ok), status: result.status ?? 0, error: result.error ?? '', day: result.day ?? '' }))
  process.exit(result.ok ? 0 : 2)
}

// The panel has a self-check button; a headless seller needs the same answer in a
// terminal, with a non-zero exit code so a script can watch it.
if (has('smoke')) {
  const checked = await ask({ op: 'saleSmoke' })
  const steps = checked.steps ?? []
  for (const one of steps) console.log((one.ok ? 'ok   ' : 'FAIL ') + one.name + (one.detail ? ' - ' + one.detail : ''))
  console.log('credits', checked.credits ?? 0, '| model', checked.model ?? '-', '| url', checked.url ?? '-')
  for (const off of disposers) { try { off() } catch {} }
  process.exit(checked.ok ? 0 : 1)
}

const state = (await ask({ op: 'sale' })).sale
console.log(JSON.stringify({
  ok: true,
  enabled: state.enabled,
  port: state.port,
  tls: state.tls,
  urls: state.urls,
  keys: state.keys?.length ?? 0,
  models: (state.catalog ?? []).map((one) => one.id),
}, null, 2))

if (has('print')) {
  for (const off of disposers) { try { off() } catch {} }
  process.exit(0)
}

const bye = () => {
  for (const off of disposers) { try { off() } catch {} }
  process.exit(0)
}
process.on('SIGINT', bye)
process.on('SIGTERM', bye)
console.log('sale node running; Ctrl-C to stop')