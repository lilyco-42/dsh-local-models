/**
 * dsh-local-models — Host half.
 *
 * Fork of Ainxin-1/dsh-local-models (MIT). Every surface described in
 * docs/DETAIL.md is implemented: GGUF metadata, the budget engine, llama-server
 * process control, automatic provider registration and the web panel.
 *
 * Local additions (see docs/FORK.md): vendor-agnostic budget detection (NVIDIA,
 * AMD discrete and AMD integrated parts), a configurable backend / device /
 * extra argv, binary auto-discovery, and a CPU-only fallback.
 */

import { appendFileSync, closeSync, createWriteStream, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync, writeSync } from 'node:fs'
import { chmod, copyFile, open, readFile, readdir, rename, rm, stat, statfs, unlink } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { Buffer } from 'node:buffer'
import { freemem, homedir, networkInterfaces, totalmem } from 'node:os'
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { basename, delimiter, dirname, extname, join } from 'node:path'
import { execFile, spawn } from 'node:child_process'
import { connect } from 'node:net'
import { createServer, get as httpGet, request as httpRequest } from 'node:http'
import { createServer as createTlsServer } from 'node:https'
import { promisify } from 'node:util'
import { kvBytesPerToken, readGguf } from './gguf.js'

const execFileAsync = promisify(execFile)

// Exported for tests: the release table is a pure function, and the only way to
// check every platform without owning every platform is to call it directly.
export { RUNTIME_BUILD, runtimeAssetName, runtimeAssetPattern }

/**
 * Credits for one call. Kept free of state so the price rule can be tested
 * without a running proxy: credits per million tokens, rounded to 6 decimals
 * because that is the smallest unit the balance headers print.
 */
/**
 * A key with a period quota stops once its spend reaches it, even when the
 * balance still has room. Pure so the rule is testable without a server.
 */
/**
 * The only paths the sale proxy forwards. A whitelist, not a passthrough:
 * llama-server grows helper routes (/props, /metrics, /slots) that customers
 * must never reach, and a new one would otherwise be exposed by default.
 */
export const SALE_ROUTES = Object.freeze({
  '/v1/chat/completions': 'chat',
  '/v1/completions': 'chat',
  '/v1/embeddings': 'embeddings',
  '/v1/responses': 'chat',
})

export const saleRouteOf = (pathname) => SALE_ROUTES[String(pathname ?? '')] ?? ''

export const saleQuotaReached = (entry) => {
  if (!entry || entry.quota == null) return false
  return Number(entry.spent ?? 0) >= Number(entry.quota)
}

/** Local calendar day, so a quota resets at the seller's midnight, not UTC's. */
export const saleDayKey = (at = new Date()) => {
  const d = at instanceof Date ? at : new Date(at)
  const pad = (n) => String(n).padStart(2, '0')
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}

/**
 * A per-second view of the last `seconds` seconds, zero-filled and oldest first.
 * `buckets` maps a whole second (epoch seconds) to what happened inside it, so
 * a seller can tell a burst from a steady trickle without reading the ledger.
 */
export const saleLiveSeries = (buckets, now = Date.now(), seconds = 60) => {
  const span = Math.max(1, Math.min(600, Math.floor(Number(seconds) || 60)))
  const latest = Math.floor(Number(now) / 1000)
  const out = []
  for (let i = span - 1; i >= 0; i -= 1) {
    const sec = latest - i
    const hit = buckets && typeof buckets.get === 'function' ? buckets.get(sec) : null
    out.push({ sec, calls: Number(hit?.calls ?? 0), credits: Number(hit?.credits ?? 0) })
  }
  return out
}

/** Emails are only ever kept as a digest: a trial list is not a mailing list. */
export const trialEmailKey = (email) => createHash('sha256').update(String(email).trim().toLowerCase()).digest('hex')

/**
 * Who may still take a trial key. Returns '' when allowed, otherwise the code
 * to answer with — the caller only maps it to a status and a sentence.
 */
export const trialBlocked = (trials, ip, emailKey, now = Date.now(), perIpMs = 24 * 60 * 60 * 1000) => {
  const list = Array.isArray(trials) ? trials : []
  if (list.some((row) => row && row.emailKey && row.emailKey === emailKey)) return 'email_used'
  if (list.some((row) => row && row.ip === ip && now - Number(row.at ?? 0) < perIpMs)) return 'ip_used'
  return ''
}

/**
 * A stale day never blocks: the counter is meant to reset, and the caller rolls
 * it over on the next call. Checking `dailyDay` here keeps the pure function
 * honest instead of relying on that side effect having happened first.
 */
export const saleDailyReached = (entry, day) => {
  if (!entry || entry.dailyQuota == null) return false
  if ((entry.dailyDay ?? '') !== day) return false
  return Number(entry.dailySpent ?? 0) >= Number(entry.dailyQuota)
}

/**
 * Whether a key has used up its in-flight slots. A local llama-server serves
 * one request at a time, so a second batch job on the same key only queues
 * behind the first and slows everyone — reject it instead of pretending.
 */

// One box, one queue: per-key concurrency cannot stop five keys from the same
// customer arriving at once, so the shop needs a ceiling of its own.

/**
 * What a seller still has to do before strangers can pay and call.
 *
 * The panel used to present every knob at once, so a fresh install looked like a
 * wall of inputs with no obvious next step: the runtime was missing, no model
 * was added, the sale port was off. This list is computed from the same state the
 * panel renders, so it cannot drift from reality.
 *
 * Each step carries the sentence to show when it is not done — the useful half of
 * a checklist is the instruction attached to the unticked box.
 */
/**
 * Whether the daily digest is due, and for which local day.
 *
 * Returns the day key (YYYY-MM-DD) when `at` (HH:MM, local) has passed and that
 * day has not been reported yet; empty string otherwise. Comparing day keys
 * instead of timestamps means a restart or a laptop lid never sends the same
 * summary twice — and a timer that fired late still reports the right day.
 */
export const saleDigestDue = (lastDay = '', at = '', now = Date.now()) => {
  const hhmm = String(at ?? '').trim()
  if (!/^\d{1,2}:\d{2}$/.test(hhmm)) return ''
  const [hour, minute] = hhmm.split(':').map(Number)
  if (!(hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59)) return ''
  const stamp = new Date(now)
  const day = `${stamp.getFullYear()}-${String(stamp.getMonth() + 1).padStart(2, '0')}-${String(stamp.getDate()).padStart(2, '0')}`
  if (lastDay === day) return ''
  return stamp.getHours() * 60 + stamp.getMinutes() >= hour * 60 + minute ? day : ''
}
export const saleReadiness = (view = {}) => {
  const keys = Array.isArray(view.keys) ? view.keys : []
  const catalog = Array.isArray(view.catalog) ? view.catalog : []
  const trial = view.trial ?? {}
  const buy = view.buy ?? {}
  const url = String(view.publicUrl ?? '')
  const steps = [
    { key: 'runtime', done: Boolean(view.serverExeFound) },
    { key: 'model', done: catalog.length > 0 },
    { key: 'running', done: catalog.some((one) => Boolean(one.ready)) },
    { key: 'selling', done: Boolean(view.enabled) },
    { key: 'publicUrl', done: /^https?:\/\//i.test(url) },
    { key: 'keys', done: keys.length > 0 },
    // A shop that offers neither a trial nor a way to buy has a closed door with
    // a price tag on it: the customer can call once and then has nowhere to go.
    { key: 'entry', done: Boolean(trial.enabled || buy.enabled) },
  ]
  return { steps, done: steps.filter((one) => one.done).length, total: steps.length }
}

// A customer who says 'it does not work' is usually hitting 401/429/402; the
// ledger only records successful calls, so failures need their own counter or
// the seller is blind. Kept in memory: failures are a live signal, not records.
// One GPU, two models sold: a request for the idle one should be able to take the
// card over, but only when nobody has used the incumbent for a while. 0 = never.
export const saleSwapAllowed = (idleMs, limitMs) => {
  const limit = Number(limitMs)
  if (!Number.isFinite(limit) || limit <= 0) return false
  const idle = Number(idleMs)
  if (!Number.isFinite(idle)) return false
  return idle >= limit
}

export const saleIdleMs = (lastUsedAt, startedAt, now = Date.now()) => {
  const used = Number(lastUsedAt) || 0
  const born = Number(startedAt) || 0
  const since = Math.max(used, born)
  if (!since) return 0
  return Math.max(0, Number(now) - since)
}
export const saleFailureSummary = (entries = [], now = Date.now(), windowMs = 3600000) => {
  const span = Math.max(60000, Number(windowMs) || 3600000)
  const recent = (Array.isArray(entries) ? entries : []).filter((one) => {
    const at = Number(one?.at)
    return Number.isFinite(at) && now - at <= span
  })
  const counts = new Map()
  for (const one of recent) {
    const code = String(one.code || 'unknown')
    counts.set(code, (counts.get(code) ?? 0) + 1)
  }
  const byCode = [...counts.entries()]
    .map(([code, n]) => ({ code, n }))
    .sort((left, right) => right.n - left.n || left.code.localeCompare(right.code))
  const last = recent.length ? recent[recent.length - 1] : null
  return { total: recent.length, windowMs: span, byCode, last }
}
export const saleQueueFull = (inflight, limit) => {
  const cap = Number(limit ?? 0)
  if (!Number.isFinite(cap) || cap <= 0) return false
  return Number(inflight ?? 0) >= cap
}
/**
 * Which Origin may call the shop from a browser. Empty list means no CORS at
 * all: a browser client gets nothing, which is the safe default for a port a
 * stranger may reach. '*' or '*.example.com' opt the seller in explicitly.
 */
export function saleCorsOrigin(patterns, origin) {
  const wanted = String(origin ?? '').trim()
  if (!wanted) return ''
  const list = (Array.isArray(patterns) ? patterns : String(patterns ?? '').split(','))
    .map((one) => String(one ?? '').trim().toLowerCase())
    .filter(Boolean)
  if (!list.length) return ''
  const lower = wanted.toLowerCase()
  const host = lower.replace(/^https?:\/\//, '').split('/')[0].split(':')[0]
  for (const pattern of list) {
    if (pattern === '*') return wanted
    if (pattern === lower) return wanted
    // '*.example.com' also matches the bare domain: a customer who owns the
    // apex and its subdomains should not need two entries.
    if (pattern.startsWith('*.')) {
      const tail = pattern.slice(1)
      if (host.endsWith(tail) || host === tail.slice(1)) return wanted
    }
  }
  return ''
}

export const saleConcurrencyBlocked = (inflight, limit) => {
  const cap = Number(limit ?? 0)
  if (!Number.isFinite(cap) || cap <= 0) return false
  return Number(inflight ?? 0) >= cap
}

/**
 * A rented key carries a deadline. Expiry is a comparison against a stored
 * timestamp, never a counter of days, because a plugin that is restarted or a
 * laptop that sleeps must not lose the deadline.
 */
export const saleExpired = (entry, now = Date.now()) => {
  const at = Number(entry?.expiresAt ?? 0)
  return Number.isFinite(at) && at > 0 && Number(now) >= at
}

/** Whole days until the deadline; null when the key never expires. */
export const saleDaysLeft = (entry, now = Date.now()) => {
  const at = Number(entry?.expiresAt ?? 0)
  if (!Number.isFinite(at) || at <= 0) return null
  return Math.ceil((at - Number(now)) / 86400000)
}

/**
 * Who is worth a message today. A seller with twenty keys cannot read the whole
 * ledger every morning, so this collapses it into a short list with one reason
 * each, ordered by urgency: the money is already gone, then deadlines pass,
 * then silence (a customer who stopped calling is the cheapest one to win back).
 */
export const SALE_ORDER_MAX = 200

/** Orders are read over the phone and retyped, so keep them short and unambiguous. */
export function saleOrderId(now = Date.now(), rand = Math.random) {
  const stamp = Number(now).toString(36).toUpperCase()
  const tail = Math.floor(rand() * 36 ** 4).toString(36).toUpperCase().padStart(4, '0')
  return 'ORD' + stamp + '-' + tail
}

/** A customer may only buy a plan the seller published: credits are not user input. */
export function salePlanOf(plans, credits) {
  const wanted = Number(credits)
  const list = Array.isArray(plans) ? plans : []
  const hit = list.find((one) => Number(one?.credits) === wanted && Number(one?.credits) > 0)
  return hit ? { credits: Number(hit.credits), yuan: Number(hit.yuan) } : null
}

export function salePlanList(raw) {
  const list = Array.isArray(raw) ? raw : []
  return list
    .map((one) => ({ credits: Number(one?.credits), yuan: Number(one?.yuan) }))
    .filter((one) => Number.isFinite(one.credits) && one.credits > 0 && one.credits <= 1e6 && Number.isFinite(one.yuan) && one.yuan > 0)
    .slice(0, 6)
}

/**
 * The key is stored once, shown once, then erased. A paid order that has been read
 * is history: keeping plaintext around turns a backup of models.json into a wallet.
 */
/**
 * A notification must never be the reason a customer sees an error, and it
 * must never carry a secret: the payload names the order, not the key.
 */
export function maskEmail(email) {
  const text = String(email ?? '').trim().toLowerCase()
  if (!text) return ''
  const at = text.indexOf('@')
  if (at <= 0) return text.slice(0, 2) + '***'
  return text.slice(0, Math.min(2, at)) + '***' + text.slice(at)
}

export function orderNotice({ order, note = '', publicUrl = '' } = {}) {
  const one = order ?? {}
  const credits = Number(one.credits ?? 0)
  const yuan = Number(one.yuan ?? 0)
  const id = String(one.id ?? '')
  const text = [
    '新订单 ' + id + ' · ' + credits + ' 积分 / ¥' + yuan,
    '邮箱：' + String(one.emailHint ?? maskEmail(one.email) ?? ''),
    note ? '付款方式：' + note : '',
    '确认收款：--confirm ' + id,
    publicUrl ? '站点：' + publicUrl : '',
  ].filter(Boolean).join('\n')
  return {
    title: '新订单 ' + id,
    text,
    payload: {
      event: 'order.created',
      order: { id, credits, yuan, email: String(one.emailHint ?? maskEmail(one.email)), at: one.at ?? null },
      pay: note,
      confirm: '--confirm ' + id,
      site: publicUrl,
    },
  }
}

export function saleOrderTake(order) {
  if (!order || order.status !== 'paid' || !order.keyPlain) return null
  const key = order.keyPlain
  order.keyPlain = null
  return key
}
/**
 * One screen the seller can send to themselves every morning: what happened
 * today, what is waiting for a human, and who to message first. Everything is
 * derived from the ledger and the order table, so it cannot drift from them.
 */
const BRIEF_REASONS = {
  order_stale: '下单未付款',
  broke: '余额用完',
  expired: '已到期',
  quota_done: '额度用完',
  expiring: '快到期',
  low_credits: '余额偏低',
  idle: '两周没调用',
  never_used: '建好还没用过',
}

export function saleBrief({ rows = [], keys = [], orders = [], now = Date.now(), soonDays = 3 } = {}) {
  const pad = (value) => String(value).padStart(2, '0')
  const dayOf = (value) => {
    const at = value instanceof Date ? value : new Date(value)
    if (Number.isNaN(at.getTime())) return 'unknown'
    return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`
  }
  const today = dayOf(new Date(now))
  let calls = 0
  let tokens = 0
  let credits = 0
  const byKey = new Map()
  for (const row of rows) {
    if (dayOf(row.at) !== today) continue
    calls += 1
    tokens += Number(row.promptTokens ?? 0) + Number(row.completionTokens ?? 0)
    credits += Number(row.credits ?? 0)
    const id = row.keyId ?? '?'
    byKey.set(id, {
      label: row.label || row.prefix || '未命名',
      credits: Number(((byKey.get(id)?.credits ?? 0) + Number(row.credits ?? 0)).toFixed(6)),
    })
  }
  credits = Number(credits.toFixed(6))
  const follow = saleFollowUps({ keys, rows, now, soonDays })
  const nudges = saleOrderNudges({ orders, now })
  const pending = orders.filter((one) => one?.status === 'pending')
  const lines = []
  lines.push(calls ? `今天 ${calls} 次调用 · ${tokens} tokens · ${credits} 积分` : '今天还没有调用')
  if (pending.length) {
    const oldest = Math.max(...nudges.map((one) => Number(one.hours ?? 0)), 0)
    lines.push(oldest ? `待确认订单 ${pending.length} 张 · 最久的等了 ${oldest} 小时` : `待确认订单 ${pending.length} 张`)
  }
  if (follow.length || nudges.length) {
    const who = [...nudges.slice(0, 2), ...follow.slice(0, 3)].map((one) => {
      const reason = BRIEF_REASONS[one.reason] ?? one.reason
      return `${one.label || '未命名'}（${reason}）`
    })
    lines.push(`要联系 ${nudges.length + follow.length} 人：${who.join('、')}${nudges.length + follow.length > who.length ? ' 等' : ''}`)
  }
  const best = [...byKey.values()].sort((a, b) => b.credits - a.credits)[0]
  if (best && best.credits > 0) lines.push(`今天花得最多：${best.label} ${best.credits.toFixed(6)} 积分`)
  // A quiet day must still read as a sentence, not as a header with no body.
  if (!calls && lines.length === 1) lines.push('没有待确认的订单，也没有要联系的客户。')
  return {
    today: { calls, tokens, credits },
    pendingOrders: pending.length,
    urgent: nudges.length + follow.length,
    top: best ?? null,
    lines,
    text: lines.join('\n'),
  }
}

/**
 * Rotate the secret of one key without touching anything else: same id, same
 * balance, same ledger history, new hash. The old secret stops working the
 * moment this lands, which is the whole point of a rotation.
 */
export function saleRotateEntry(entry, raw, digest, at) {
  return { ...entry, prefix: String(raw).slice(0, 10), hash: digest, rotatedAt: at }
}
export const FOLLOW_UP_ORDER = ['order_stale', 'broke', 'expired', 'quota_done', 'expiring', 'low_credits', 'idle', 'never_used']

export function saleFollowUps({ keys = [], rows = [], now = Date.now(), soonDays = 3, idleDays = 14, lowCredits = 0.5 } = {}) {
  const lastCall = new Map()
  for (const row of rows) {
    const id = row?.keyId
    if (!id) continue
    // Ledger rows store an ISO timestamp; older hand-edited ones may be epoch.
    const at = Date.parse(row.at) || Number(row.at) || 0
    if (at > (lastCall.get(id) ?? 0)) lastCall.set(id, at)
  }
  const out = []
  for (const entry of keys) {
    if (!entry || entry.disabled) continue
    const credits = entry.credits == null ? null : Number(entry.credits)
    const daysLeft = saleDaysLeft(entry, now)
    const at = lastCall.get(entry.id) ?? 0
    const created = Date.parse(entry.createdAt ?? '') || now
    let reason = ''
    // One reason per key: the first that applies is the one worth saying.
    if (credits != null && credits <= 0) reason = 'broke'
    else if (daysLeft != null && daysLeft < 0) reason = 'expired'
    else if (entry.quota != null && Number(entry.spent ?? 0) >= Number(entry.quota)) reason = 'quota_done'
    else if (daysLeft != null && daysLeft <= soonDays) reason = 'expiring'
    else if (credits != null && credits <= lowCredits) reason = 'low_credits'
    else if (Number(now) - (at || created) > idleDays * 86400000) reason = at ? 'idle' : 'never_used'
    if (!reason) continue
    out.push({ id: entry.id, label: entry.label, prefix: entry.prefix, reason, credits, daysLeft, lastAt: at || null })
  }
  out.sort((one, two) => FOLLOW_UP_ORDER.indexOf(one.reason) - FOLLOW_UP_ORDER.indexOf(two.reason))
  return out
}

/** One sentence the seller can paste into a chat window; no dashboard dump. */
export const saleFollowUpText = (one) => {
  const who = one?.label || '你好'
  const money = one?.credits == null ? '按次计费' : `余额 ${Number(one.credits).toFixed(6)} 积分`
  switch (one?.reason) {
    case 'broke':
      return `${who}，你的密钥余额已用完（${money}），充值后即可继续调用。`
    case 'expired':
      return `${who}，你的密钥已到期，${money} 仍然保留，续期后立刻可用。`
    case 'quota_done':
      return `${who}，本周期额度已用完，${money} 还在，重置额度后可以继续。`
    case 'expiring':
      return `${who}，你的密钥 ${one.daysLeft} 天后到期，${money}，需要续期吗？`
    case 'low_credits':
      return `${who}，你的密钥余额只剩 ${money.replace('余额 ', '')}，建议提前充值。`
    case 'idle':
      return `${who}，你有两周没调用了，${money} 还在，需要调整模型或额度吗？`
    default:
      return `${who}，你的密钥建好之后还没用过，${money}，需要我帮你跑一个示例吗？`
  }
};

/**
 * An unpaid order is a customer who wanted to buy and then went quiet: the one thing
 * worth chasing. Paid orders are already keys, so they show up as keys, not orders.
 */
export function saleOrderNudges({ orders = [], now = Date.now(), staleHours = 24 } = {}) {
  const stale = Number(staleHours) * 3600000
  const out = []
  for (const order of orders) {
    if (!order || order.status !== 'pending') continue
    const at = Date.parse(order.at ?? '') || Number(order.at) || 0
    if (!at) continue
    const ago = Number(now) - at
    if (ago < stale) continue
    out.push({
      kind: 'order',
      id: order.id,
      label: order.emailHint || '',
      prefix: order.id,
      reason: 'order_stale',
      credits: order.credits == null ? null : Number(order.credits),
      yuan: order.yuan == null ? null : Number(order.yuan),
      hours: Math.floor(ago / 3600000),
      lastAt: at,
    })
  }
  // Oldest first: the customer who has waited longest is the one to write to first.
  out.sort((one, two) => one.lastAt - two.lastAt)
  return out
}

export const saleOrderNudgeText = (one) => {
  const money = one?.credits == null ? '' : `（${one.credits} 积分 / ${one.yuan ?? '?'} 元）`
  return `你好，订单 ${one?.id ?? ''}${money}还没收到付款，已经创建 ${one?.hours ?? 0} 小时了。付好后回复我，密钥马上给你。`
}
/**
 * Pending orders that nobody paid for. Returned as ids, not a mutated array, so the
 * decision stays testable and the caller decides when to write the file.
 *
 * A closed order is not a deleted one: the seller may still receive a transfer two
 * days late, so 'expired' stays confirmable — it only stops counting against the
 * customer's three-order limit and stops nagging the seller.
 */
export function saleOrderExpire(orders = [], { now = Date.now(), hours = 48 } = {}) {
  const limit = Number(hours) * 3600000
  if (!(limit > 0)) return []
  const out = []
  for (const order of Array.isArray(orders) ? orders : []) {
    if (!order || order.status !== 'pending') continue
    const at = Date.parse(order.at ?? '') || Number(order.at) || 0
    if (!at) continue
    if (Number(now) - at < limit) continue
    out.push(order.id)
  }
  return out
}
/** The rotated ledger files older than the retention window, oldest last. */
export const ledgerSegmentsToDelete = (names, keep = 12) =>
  names
    .filter((name) => /^sale-ledger-\d{8}-\d{6}\.jsonl$/.test(name))
    .sort()
    .reverse()
    .slice(keep)

export const saleCost = (promptTokens, completionTokens, inputPerM, outputPerM) =>
  Number(((Number(promptTokens) * Number(inputPerM) + Number(completionTokens) * Number(outputPerM)) / 1e6).toFixed(6))

/** Host services this plugin reads. */
export const inject = ['webServer']

/**
 * Decide whether a crashed model may be started again.
 *
 * A server that dies on every load must not turn into a restart loop: attempts
 * are counted inside a window, and a crash long after the last one starts a
 * fresh count. The delay grows with the attempt so a broken binary is retried
 * three times, not three hundred.
 */
export function restartPlan(entry, max = 3, now = Date.now(), windowMs = 600000) {
  const cap = Number(max ?? 0)
  const last = entry && typeof entry === 'object' ? entry : null
  const count = last && Number.isFinite(last.count) ? last.count : 0
  const first = last && Number.isFinite(last.first) ? last.first : now
  const span = Math.max(1000, Number(windowMs) || 600000)
  const fresh = now - first > span
  const used = fresh ? 0 : count
  if (!(cap > 0) || used >= cap) {
    return { allowed: false, count: used, first: fresh ? now : first, delay: 0 }
  }
  const next = used + 1
  return { allowed: true, count: next, first: fresh ? now : first, delay: 2000 * next }
}
const DEFAULTS = {
  modelsDir: 'local-models',
  portStart: 8200,
  // Path to llama-server. Empty means "search for it": the plugin then looks at
  // $LLAMA_SERVER, <modelsDir>/bin/llama-server and every PATH entry, so a
  // system-wide install needs no configuration at all.
  serverExe: '',
  // Backend hint. `auto` lets llama-server pick whatever the binary was built
  // with; `cpu` forces zero offloaded layers, which is the only way to run on a
  // machine with no supported accelerator.
  backend: 'auto',
  // Passed through as `--device` when set (e.g. 'Vulkan0' or 'Vulkan0,Vulkan1').
  device: '',
  // Overrides the computed layer count. null keeps the recommendation.
  gpuLayers: null,
  // Manual budget in MiB, for cards or drivers the probes cannot read. 0 keeps
  // whatever was detected.
  vramOverrideMiB: 0,
  // Extra argv tokens, one per entry (no shell splitting). Useful for a backend
  // flag this plugin does not model, e.g. '-fa' or '--no-mmap'.
  extraArgs: [],
  // Hugging Face access token, only needed for gated or private repositories.
  // $HF_TOKEN / $HUGGING_FACE_HUB_TOKEN are read when this is empty.
  hfToken: '',
  // llama.cpp release the panel installs when no llama-server exists yet.
  // Empty keeps RUNTIME_BUILD; set a tag such as b13100 to move it.
  llamaBuild: '',
  // Default relay for the panel's one-click provider setup. Empty disables the
  // prefill but the field stays usable.
  relayUrl: 'https://dev.lain42.top/relay/v1',
  // Port the resale proxy listens on when selling is switched on. One port for
  // the whole plugin: every customer key picks its own model through `models`.
  salePort: 8890,
  saleTlsCert: '',
  saleTlsKey: '',
  // Optional public origin used in the customer hand-out, e.g. https://api.example.com/v1.
  salePublicUrl: '',
  // Self-service trial keys. Off by default: handing out keys is a decision.
  saleTrial: false,
  // What one trial key is worth: a balance to spend, a smaller daily cap so a
  // single actor cannot drain the balance in one burst, and a rate limit.
  saleTrialCredits: 0.5,
  saleTrialDaily: 0.1,
  saleTrialRpm: 5,
  // A trial key is rented, not sold: it dies on its own after this many days.
  saleTrialDays: 7,
  // One trial per email, and one per address per this window.
  saleTrialPerIpMs: 86400000,
  // Set true when a reverse proxy fronts the sale port, so trials count the
  // real client from X-Forwarded-For instead of every caller sharing one IP.
  saleTrustProxy: false,
  saleTopupNote: '',
  // Self-service purchase: the customer picks a plan, the seller confirms the
  // money by hand, and only then does a key exist. No gateway is involved.
  saleBuy: false,
  saleBuyNote: '',
  saleBuyPlans: [
    { credits: 10, yuan: 1 },
    { credits: 50, yuan: 5 },
    { credits: 200, yuan: 20 },
  ],
  // An unpaid order closes itself after this many hours: it stops counting
  // against the customer's three-order limit and stops nagging the seller.
  // The record stays and can still be confirmed if the money arrives late.
  orderExpireHours: 48,
  saleAutoStart: false,
  // 0 = never displace a running model; otherwise ms of quiet before it may be swapped out.
  saleSwapIdleMs: 0,
  saleNotifyUrl: '',
  saleNotifyFormat: 'json',
  saleNotifyTimeoutMs: 6000,
  // HH:MM local; empty means no daily digest. Uses saleNotifyUrl as the channel.
  saleDigestAt: '',
  // A model that dies on its own (driver reset, OOM, a killed child) is
  // brought back, because a shop that only sells while the seller is awake
  // is not a shop. Disabled for deliberate stops, and capped so a model that
  // never loads cannot spin forever.
  autoRestart: true,
  autoRestartMax: 3,
  // Shop-wide ceiling on in-flight calls. 0 = unlimited; one GPU usually
  // wants 1-2 so a queue never builds up behind a single card.
  saleMaxInflight: 0,
  saleCors: '',
  saleHeartbeatMs: 15000,
  threads: 8,
  startupTimeoutMs: 180000,
  // Attach a matching vision projector automatically. It costs the same VRAM
  // budget as weights, so on a small card it can drop the context by a tier;
  // set false for text-only use and the full context comes back.
  attachProjector: true,
  // Start the current model as soon as DSH loads, so a restart does not leave
  // the model menu pointing at nothing.
  autoStart: false,
}

/** Extensions offered in the browser and accepted by `add`. */
const MODEL_EXTENSIONS = ['.gguf']

/**
 * Ids that a chat-completions endpoint lists but that no chat turn can use:
 * embeddings, rerankers, speech, and image/video generators. A relay publishes
 * all of them from the same catalogue, so the picker has to drop them by name.
 */
const NON_CHAT_MODEL = /embed|rerank|tts|asr|whisper|sdxl|flux|lyria|bge|clip|cosyvoice|sensevoice|image|audio|video/i

/**
 * Downloadable models, mirror-first.
 *
 * `bytes` is the published `x-linked-size`: a finished `.part` is verified
 * against it instead of trusted, and a mismatch keeps the partial file so the
 * next attempt resumes. The table is the same one install.sh offers, so the
 * panel and the installer never disagree.
 */
/**
 * The catalog note is Chinese prose with a size prefix. The client shows the
 * size itself, so what is left is a one-line reason to pick this model — and
 * that sentence has to exist in the reader's language too. Tagging it keeps
 * the table readable while giving the panel something to translate.
 */
const CATALOG_TAGS = {
  '最快，用于验证链路': 'fast',
  '通用小模型': 'general',
  '推荐起步': 'starter',
  '8 GB 内存可跑': 'mem8',
  '需 16 GB 内存': 'mem16',
  '需 32 GB 内存': 'mem32',
  'MoE，激活 3B': 'moe',
  '写代码': 'code',
  '带推理': 'reasoning',
  '多模态': 'multimodal',
}

/** The part of a catalog note after the size prefix, e.g. `4.7 GB · 写代码`. */
const noteSuffix = (note) => String(note ?? '').replace(/^[\d.]+\s*(GB|MB)\s*·?\s*/i, '').trim()

const CATALOG = `
qwen3-0.6b|unsloth/Qwen3-0.6B-GGUF|Qwen3-0.6B-Q4_K_M.gguf|396705472|0.4 GB · 最快，用于验证链路
qwen3-1.7b|unsloth/Qwen3-1.7B-GGUF|Qwen3-1.7B-Q4_K_M.gguf|1107409472|1.1 GB · 通用小模型
qwen3-4b|unsloth/Qwen3-4B-GGUF|Qwen3-4B-Q4_K_M.gguf|2497281312|2.5 GB · 推荐起步
qwen3-8b|unsloth/Qwen3-8B-GGUF|Qwen3-8B-Q4_K_M.gguf|5027784512|5.0 GB · 8 GB 内存可跑
qwen3-14b|unsloth/Qwen3-14B-GGUF|Qwen3-14B-Q4_K_M.gguf|9001753984|9.0 GB · 需 16 GB 内存
qwen3-32b|unsloth/Qwen3-32B-GGUF|Qwen3-32B-Q4_K_M.gguf|19762150048|19.8 GB · 需 32 GB 内存
qwen3-30b-a3b|unsloth/Qwen3-30B-A3B-GGUF|Qwen3-30B-A3B-Q4_K_M.gguf|18556686912|18.6 GB · MoE，激活 3B
qwen2.5-0.5b|Qwen/Qwen2.5-0.5B-Instruct-GGUF|qwen2.5-0.5b-instruct-q4_k_m.gguf|491400032|0.5 GB
qwen2.5-1.5b|Qwen/Qwen2.5-1.5B-Instruct-GGUF|qwen2.5-1.5b-instruct-q4_k_m.gguf|1117320736|1.1 GB
qwen2.5-3b|Qwen/Qwen2.5-3B-Instruct-GGUF|qwen2.5-3b-instruct-q4_k_m.gguf|2104932768|2.1 GB
qwen2.5-7b|bartowski/Qwen2.5-7B-Instruct-GGUF|Qwen2.5-7B-Instruct-Q4_K_M.gguf|4683074240|4.7 GB
qwen2.5-coder-1.5b|bartowski/Qwen2.5-Coder-1.5B-Instruct-GGUF|Qwen2.5-Coder-1.5B-Instruct-Q4_K_M.gguf|986048800|1.0 GB · 写代码
qwen2.5-coder-7b|Qwen/Qwen2.5-Coder-7B-Instruct-GGUF|qwen2.5-coder-7b-instruct-q4_k_m.gguf|4683073536|4.7 GB · 写代码
qwen2.5-coder-14b|bartowski/Qwen2.5-Coder-14B-Instruct-GGUF|Qwen2.5-Coder-14B-Instruct-Q4_K_M.gguf|8988111072|9.0 GB · 写代码
deepseek-r1-qwen-1.5b|bartowski/DeepSeek-R1-Distill-Qwen-1.5B-GGUF|DeepSeek-R1-Distill-Qwen-1.5B-Q4_K_M.gguf|1117320800|1.1 GB · 带推理
deepseek-r1-qwen-7b|bartowski/DeepSeek-R1-Distill-Qwen-7B-GGUF|DeepSeek-R1-Distill-Qwen-7B-Q4_K_M.gguf|4683073504|4.7 GB · 带推理
deepseek-r1-0528-qwen3-8b|unsloth/DeepSeek-R1-0528-Qwen3-8B-GGUF|DeepSeek-R1-0528-Qwen3-8B-Q4_K_M.gguf|5027785216|5.0 GB · 带推理
llama-3.2-1b|bartowski/Llama-3.2-1B-Instruct-GGUF|Llama-3.2-1B-Instruct-Q4_K_M.gguf|807694464|0.8 GB
llama-3.2-3b|bartowski/Llama-3.2-3B-Instruct-GGUF|Llama-3.2-3B-Instruct-Q4_K_M.gguf|2019377696|2.0 GB
gemma-2-2b|bartowski/gemma-2-2b-it-GGUF|gemma-2-2b-it-Q4_K_M.gguf|1708582752|1.7 GB
gemma-3-4b|unsloth/gemma-3-4b-it-GGUF|gemma-3-4b-it-Q4_K_M.gguf|2489894016|2.5 GB · 多模态
phi-4-mini|bartowski/microsoft_Phi-4-mini-instruct-GGUF|microsoft_Phi-4-mini-instruct-Q4_K_M.gguf|2491874688|2.5 GB
mistral-7b-v0.3|bartowski/Mistral-7B-Instruct-v0.3-GGUF|Mistral-7B-Instruct-v0.3-Q4_K_M.gguf|4372812000|4.4 GB
`.trim().split('\n').map((line) => {
  const [alias, repo, file, bytes, note] = line.split('|')
  return { alias, repo, file, bytes: Number(bytes), note }
})

/**
 * Candidate URLs for one model, in the order they are tried.
 *
 * `HF_ENDPOINT` wins when set, then the two China mirrors, then upstream. The
 * mirrors serve identical bytes; ModelScope uses `/resolve/master/` while the
 * Hugging Face protocol uses `/resolve/main/`.
 */
function mirrorUrls(repo, file) {
  const urls = []
  const endpoint = (process.env.HF_ENDPOINT ?? '').trim().replace(/\/+$/, '')
  if (endpoint) urls.push(`${endpoint}/${repo}/resolve/main/${file}`)
  urls.push(`https://hf-mirror.com/${repo}/resolve/main/${file}`)
  urls.push(`https://modelscope.cn/models/${repo}/resolve/master/${file}`)
  urls.push(`https://huggingface.co/${repo}/resolve/main/${file}`)
  return [...new Set(urls)]
}

// A customer whose first mirror is blocked needs a way to say "try the next
// one" without wiping a half-finished .part. Rotation keeps the attempt order
// explicit instead of hiding it inside a loop index.
export function rotateMirrors(urls, start = 0) {
  const list = Array.isArray(urls) ? urls : []
  if (list.length < 2) return [...list]
  const offset = Number.isInteger(start) && start > 0 ? start % list.length : 0
  return [...list.slice(offset), ...list.slice(0, offset)]
}

// HF publishes exact sizes, so a 10% margin covers the filesystem's own bookkeeping
// (and the .part file living beside the final one). Without the margin a download
// that fits on paper dies at 99% with ENOSPC, which reads like a network failure.
export function enoughDisk(freeBytes, needBytes) {
  const need = Number(needBytes) || 0
  if (need <= 0) return true
  return Number(freeBytes) >= need * 1.1
}

export function formatAttempts(attempts, limit = 3) {
  const rows = (Array.isArray(attempts) ? attempts : []).slice(-limit)
  return rows.map((a) => `${hostOf(a.url)} → ${a.error}`).join('；')
}

function hostOf(url) {
  try {
    return new URL(url).host
  } catch {
    return String(url ?? '')
  }
}

/**
 * Bases for the Hugging Face **API** (browse/search), mirror-first.
 *
 * The mirrors proxy /api as well as /resolve, so the same search works from a
 * network that cannot reach huggingface.co. Order matches mirrorUrls().
 */
function hfApiBases() {
  const bases = []
  const endpoint = (process.env.HF_ENDPOINT ?? '').trim().replace(/\/+$/, '')
  if (endpoint) bases.push(endpoint)
  bases.push('https://hf-mirror.com', 'https://huggingface.co')
  return [...new Set(bases)]
}

/** Authorization header for gated repos, empty when no token is configured. */
function hfAuthHeader(cfg) {
  const token = (cfg.hfToken || process.env.HF_TOKEN || process.env.HUGGING_FACE_HUB_TOKEN || '').trim()
  return token ? { authorization: `Bearer ${token}` } : {}
}

/** GET one API path from the first base that answers. Throws a readable error. */
async function hfApiGet(cfg, path, timeoutMs = 20000) {
  let lastError = ''
  for (const base of hfApiBases()) {
    try {
      const res = await fetch(base + path, {
        headers: { accept: 'application/json', ...hfAuthHeader(cfg) },
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (res.status === 401 || res.status === 403) {
        throw new Error(`Hugging Face 返回 ${res.status}：该仓库需要访问令牌，请在插件配置里填 hfToken（或设置环境变量 HF_TOKEN）`)
      }
      if (res.status === 404) throw new Error('Hugging Face 返回 404：找不到该仓库')
      if (!res.ok) throw new Error(`Hugging Face 返回 HTTP ${res.status}`)
      return await res.json()
    } catch (error) {
      lastError = String(error?.message ?? error)
    }
  }
  throw new Error(lastError || 'Hugging Face API 请求失败')
}

/**
 * llama.cpp release downloaded when a machine has no llama-server yet.
 *
 * A plugin that only runs when the user has already built llama.cpp is not
 * "works on install". This table mirrors install.sh so the panel and the
 * script fetch the same release for the same platform.
 */
const RUNTIME_REPO = 'ggml-org/llama.cpp'
const RUNTIME_BUILD = 'b13070'
const RUNTIME_PROXIES = ['https://gh-proxy.com/', 'https://ghfast.top/']

/** Backend implied by the platform; '' when the caller must decide. */
function runtimeBackend(backend, platform = process.platform) {
  if (platform === 'darwin') return 'metal'
  const value = String(backend ?? '').toLowerCase()
  return ['cuda', 'vulkan', 'rocm', 'cpu', 'metal'].includes(value) ? value : ''
}

/** Asset-name pattern for one platform / arch / backend combination. */
function runtimeAssetPattern(platform, arch, backend) {
  const pick = runtimeBackend(backend, platform)
  if (platform === 'linux') {
    if (arch === 'arm64') return /bin-ubuntu-arm64\.tar\.gz$/
    if (pick === 'cuda') return /bin-ubuntu-cuda-[\d.]+-x64\.tar\.gz$/
    if (pick === 'rocm') return /bin-ubuntu-rocm-[\d.]+-x64\.tar\.gz$/
    if (pick === 'vulkan') return /bin-ubuntu-vulkan-x64\.tar\.gz$/
    return /bin-ubuntu-x64\.tar\.gz$/
  }
  if (platform === 'darwin') {
    return arch === 'arm64' ? /bin-macos-arm64\.tar\.gz$/ : /bin-macos-x64\.tar\.gz$/
  }
  if (platform === 'win32') {
    if (arch === 'arm64') return /bin-win-cpu-arm64\.zip$/
    if (pick === 'cuda') return /bin-win-cuda-[\d.]+-x64\.zip$/
    if (pick === 'vulkan') return /bin-win-vulkan-x64\.zip$/
    return /bin-win-cpu-x64\.zip$/
  }
  return null
}

/**
 * Asset name built from the table alone, for the kinds whose name carries no
 * toolchain version (vulkan / cpu / metal). Null when only the release API
 * can name it, so the caller reports that instead of guessing a URL.
 */
function runtimeAssetName(build, platform, arch, backend) {
  const pick = runtimeBackend(backend, platform)
  const tag = `llama-${build}-`
  if (platform === 'linux') {
    if (arch === 'arm64') return `${tag}bin-ubuntu-arm64.tar.gz`
    if (pick === 'vulkan') return `${tag}bin-ubuntu-vulkan-x64.tar.gz`
    if (pick === 'cpu' || !pick) return `${tag}bin-ubuntu-x64.tar.gz`
    return null
  }
  if (platform === 'darwin') {
    return arch === 'arm64' ? `${tag}bin-macos-arm64.tar.gz` : `${tag}bin-macos-x64.tar.gz`
  }
  if (platform === 'win32') {
    if (arch === 'arm64') return `${tag}bin-win-cpu-arm64.zip`
    if (pick === 'vulkan') return `${tag}bin-win-vulkan-x64.zip`
    if (pick === 'cpu' || !pick) return `${tag}bin-win-cpu-x64.zip`
    return null
  }
  return null
}

/** Download URLs for one asset: GitHub first, then the China proxies. */
function runtimeUrls(build, name) {
  const base = `https://github.com/${RUNTIME_REPO}/releases/download/${build}/${name}`
  return [...new Set([base, ...RUNTIME_PROXIES.map((proxy) => proxy + base)])]
}

/**
 * Resolve the asset for this machine through the release API, then fall back
 * to the table. The API is the only way to name a cuda or rocm asset, because
 * those embed the toolchain version; a table entry is used only when the API
 * cannot be reached and the name is deterministic.
 */
/**
 * The CUDA build ships a separate `cudart-…` bundle that matches the same
 * pattern but carries only the runtime DLLs. Sorting alphabetically picks it
 * ("cudart-" < "llama-"), the download looks fine, and then there is no
 * llama-server inside the archive at all.
 */
export function pickRuntimeAsset(names, pattern) {
  const rank = (name) => (name.startsWith('llama-') ? 0 : 1)
  return names
    .filter((name) => pattern.test(name))
    .filter((name) => !/(^|[-/])cudart-/.test(name))
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
}


/**
 * The asset record behind a name match, with its download URL.
 *
 * pickRuntimeAsset works on names, but the download needs the URL the release
 * API carries. Reading `.name` off a string yields undefined, which used to end
 * as a request for `.../undefined` and a bare `HTTP 403` — the exact failure the
 * unit test did not cover because it only exercised the name list.
 */
export function pickRuntimeAssetInfo(assets, pattern) {
  const list = Array.isArray(assets) ? assets : []
  const hit = pickRuntimeAsset(list.map((item) => String(item?.name ?? '')), pattern)[0]
  if (!hit) return null
  const found = list.find((item) => String(item?.name ?? '') === hit)
  return { name: hit, url: String(found?.browser_download_url ?? '') }
}async function resolveRuntimeAsset(build, platform, arch, backend) {
  const pattern = runtimeAssetPattern(platform, arch, backend)
  let lastError = '运行平台不受支持'
  if (pattern) {
    for (const base of ['https://api.github.com', ...RUNTIME_PROXIES.map((p) => `${p}https://api.github.com`)]) {
      try {
        const res = await fetch(`${base}/repos/${RUNTIME_REPO}/releases/tags/${build}`, {
          headers: { accept: 'application/vnd.github+json' },
          signal: AbortSignal.timeout(20000),
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const release = await res.json()
        const assets = Array.isArray(release.assets) ? release.assets : []
        const hit = pickRuntimeAssetInfo(assets, pattern)
        if (hit) return hit
        lastError = `构建 ${build} 里没有匹配 ${pattern} 的资产`
      } catch (error) {
        lastError = String(error?.message ?? error)
      }
    }
  }
  const name = runtimeAssetName(build, platform, arch, backend)
  if (name) return { name, url: '' }
  throw new Error(`找不到可用的 llama.cpp 构建：${lastError}`)
}
/** Read a JSON file, returning `fallback` when it is absent or unreadable. */
function readJson(path, fallback) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return fallback
  }
}

/**
 * Write JSON with a trailing newline so diffs stay readable.
 *
 * The store holds every customer key and balance, so it is never truncated in
 * place: the body is written to a temp file, flushed to disk, and only then
 * renamed over the original. A crash (or a full disk) leaves the previous
 * store intact instead of a half-written one that reads back as empty.
 */
/**
 * Apply repairs computed from an old snapshot onto whatever is on disk now.
 *
 * The startup pass takes seconds (it reads GGUF headers and rewrites provider
 * rows), and it used to write its whole snapshot back at the end: a key or a
 * top-up created in that window vanished, which looks exactly like data loss.
 */
/**
 * Put a backup's keys back without trampling what is already live.
 *
 * A key that still exists wins: its balance and spend counters have moved
 * since the export, and the file is newer than the backup by definition.
 */
export function mergeRestoredKeys(current, backup) {
  const keys = Array.isArray(current) ? current : []
  const have = new Set(keys.map((one) => one.hash))
  const added = []
  for (const entry of Array.isArray(backup) ? backup : []) {
    if (!entry || typeof entry !== 'object') continue
    if (typeof entry.hash !== 'string' || !/^[0-9a-f]{64}$/.test(entry.hash)) continue
    if (have.has(entry.hash)) continue
    have.add(entry.hash)
    added.push({
      id: typeof entry.id === 'string' && entry.id ? entry.id : 'k_' + randomUUID(),
      label: entry.label ?? '',
      prefix: entry.prefix ?? '',
      hash: entry.hash,
      disabled: Boolean(entry.disabled),
      requests: Number(entry.requests ?? 0),
      promptTokens: Number(entry.promptTokens ?? 0),
      completionTokens: Number(entry.completionTokens ?? 0),
      credits: entry.credits == null ? null : Number(entry.credits),
      rpm: Number(entry.rpm ?? 0),
      models: Array.isArray(entry.models) ? entry.models.filter((one) => typeof one === 'string') : [],
      quota: entry.quota == null ? null : Number(entry.quota),
      spent: Number(entry.spent ?? 0),
      dailyQuota: entry.dailyQuota == null ? null : Number(entry.dailyQuota),
      dailySpent: Number(entry.dailySpent ?? 0),
      dailyDay: entry.dailyDay ?? '',
      inputPerM: entry.inputPerM == null ? null : Number(entry.inputPerM),
      outputPerM: entry.outputPerM == null ? null : Number(entry.outputPerM),
      createdAt: entry.createdAt ?? new Date().toISOString(),
      lastUsedAt: entry.lastUsedAt ?? '',
    })
  }
  return { keys: [...keys, ...added], added: added.length }
}
export function mergeModelRepairs(fresh, computed) {
  const models = Array.isArray(fresh?.models) ? fresh.models : []
  for (const model of computed?.models ?? []) {
    const target = models.find((one) => one.id === model.id)
    if (!target) continue
    if (model.port && !target.port) target.port = model.port
    if (model.launch) target.launch = model.launch
  }
  return fresh
}
export function writeJson(path, value, mode = 0o644) {
  const body = `${JSON.stringify(value, null, 2)}\n`
  const temp = `${path}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
  const fd = openSync(temp, 'w', mode)
  try {
    writeSync(fd, body)
    fsyncSync(fd)
  } finally {
    closeSync(fd)
  }
  renameSync(temp, path)
}

/** Read a request body as UTF-8 text, bounded. */
function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        reject(new Error('body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

/** Answer with JSON and no-store caching. */
function sendJson(res, status, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

/**
 * Admit only this machine's own page.
 *
 * Three independent gates, because this route can spawn a process:
 *   1. the peer must be loopback;
 *   2. the Origin header must match Host (browsers always send it cross-origin);
 *   3. a custom header must be present, which no cross-origin simple request
 *      can set — a page that tries triggers a CORS preflight we never answer.
 */
function allowOwnerRequest(req) {
  const remote = req.socket?.remoteAddress ? String(req.socket.remoteAddress) : ''
  const loopback = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1'
  if (!loopback) {
    const host = typeof req.headers.host === 'string' ? req.headers.host : ''
    const origin = req.headers.origin
    let sameHost = false
    try {
      sameHost = typeof origin === 'string' && new URL(origin).host === host
    } catch {
      sameHost = false
    }
    if (!sameHost) return false
  }

  // A browser cannot attach this header cross-origin without a preflight.
  if (req.headers['x-local-models'] !== '1') return false

  // JSON only: a text/plain body is a CORS-simple request, so accepting it
  // would reopen the hole the header above closes.
  const contentType = String(req.headers['content-type'] ?? '')
  if (!contentType.toLowerCase().startsWith('application/json')) return false

  return true
}

/**
 * Headroom to keep free, in MiB.
 *
 * This absorbs the desktop compositor plus llama.cpp's own compute buffers,
 * which the estimate below does not model. It is calibrated, not guessed: on
 * this machine a 27B model with a 600 MB projector at 64K q4_0 measures 7896 MiB
 * used out of 8188, i.e. ~292 MiB free, and that runs at full speed. So the
 * figure must sit below 8188 - 7423 = 765 for the top context tier to be
 * reachable, and a flat 700 reproduces the proven configuration exactly.
 *
 * A flat value beats a percentage: the desktop does not grow with the card, so
 * 12% starved this 8 GB card of a whole context tier while doing nothing useful
 * on a large one.
 */
const RESERVE_MIB = 700

/** KV cache element types llama-server accepts. */
const KV_TYPES = ['f16', 'q8_0', 'q4_0']

/** Every drive letter that exists, for the browser's root listing. */
async function listDrives() {
  const letters = 'CDEFGHIJKLMNOPQRSTUVWXYZAB'.split('')
  const found = []
  await Promise.all(
    letters.map(async (letter) => {
      const root = `${letter}:\\`
      try {
        await stat(root)
        found.push(root)
      } catch {
        /* absent drive */
      }
    }),
  )
  return found.sort()
}

/**
 * Probe whether something is listening on a loopback port.
 * @returns {Promise<boolean>}
 */
function probePort(port, host = '127.0.0.1', timeoutMs = 700) {
  return new Promise((resolve) => {
    const socket = connect({ host, port })
    let settled = false
    const finish = (value) => {
      if (settled) return
      settled = true
      socket.destroy()
      resolve(value)
    }
    socket.setTimeout(timeoutMs)
    socket.once('connect', () => finish(true))
    socket.once('timeout', () => finish(false))
    socket.once('error', () => finish(false))
  })
}

/**
 * First free port at or above `start`, scanning a bounded range.
 *
 * `taken` holds ports already promised to other models. A port probes as free
 * while its model is stopped, so without this every model added in one session
 * received the same port — and the model picker then pointed every entry at
 * whichever model happened to be running.
 */
async function findFreePort(start, taken = null) {
  for (let port = start; port < start + 100; port += 1) {
    if (taken?.has(port)) continue
    if (!(await probePort(port))) return port
  }
  return null
}

/**
 * Wait until the server reports healthy.
 *
 * A TCP connect is not enough: llama-server binds its listening socket before
 * it finishes loading weights, so a raw connect succeeds seconds before the
 * model is usable. Only `GET /health` returning 200 means requests can be
 * served.
 */
async function waitReady(port, timeoutMs, isDead = null) {
  const deadline = Date.now() + timeoutMs
  const probe = () => new Promise((resolve) => {
    const req = httpGet(`http://127.0.0.1:${port}/health`, (res) => {
      res.resume()
      resolve(res.statusCode === 200)
    })
    req.setTimeout(1200, () => { req.destroy(); resolve(false) })
    req.on('error', () => resolve(false))
  })

  while (Date.now() < deadline) {
    // A child that exited on its own command line will never answer, so the
    // caller must not sit here for the full startup timeout on every attempt.
    if (typeof isDead === 'function' && isDead()) return false
    if (await probe()) return true
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
  return false
}

/**
 * Read the GPU's total memory in MiB.
 *
 * Three sources are probed, most trustworthy first:
 *   1. nvidia-smi — a dedicated pool, total plus free;
 *   2. amd-smi / rocm-smi — a discrete card reports VRAM, an integrated part
 *      reports a small carve-out plus a large GTT window backed by system RAM,
 *      so its budget is `carve-out + GTT` capped by what the kernel can still
 *      hand out;
 *   3. the kernel itself — no accelerator, which is still a usable budget for
 *      CPU inference.
 *
 * The figure is a budget (bytes the model may occupy), not the size of the
 * card, and `source` travels with it so the panel can say where the number came
 * from instead of presenting a guess as a measurement.
 */
async function runQuiet(cmd, args, timeoutMs = 8000) {
  try {
    const { stdout } = await execFileAsync(cmd, args, { timeout: timeoutMs, windowsHide: true })
    return String(stdout ?? '')
  } catch {
    return ''
  }
}

/** Total and available system RAM in MiB, from /proc/meminfo or os. */
async function systemBudgetMiB() {
  const totalMiB = Math.round(totalmem() / 1024 ** 2)
  try {
    const text = await readFile('/proc/meminfo', 'utf8')
    const available = /^MemAvailable:\s+(\d+) kB/m.exec(text)
    if (available) {
      // 0.85: leave the desktop and the model's own compute buffers room; a
      // budget taken to the last MiB ends in swap thrash, not a faster answer.
      return { totalMiB, freeMiB: Math.round((Number(available[1]) / 1024) * 0.85) }
    }
  } catch {
    /* not Linux, or unreadable */
  }
  return { totalMiB, freeMiB: Math.round(Math.max(0, freemem() / 1024 ** 2) * 0.85) }
}

/** First `(B)` figure on the line carrying `label`, or null. */
function pickBytes(text, label) {
  const line = text.split('\n').find((row) => row.includes(label))
  if (!line) return null
  const match = /\(B\):\s*(\d+)/.exec(line)
  return match ? Number.parseInt(match[1], 10) : null
}

/** AMD budget through rocm-smi; null when no AMD tooling answers. */
async function detectAmdBudget() {
  const vramText = await runQuiet('rocm-smi', ['--showmeminfo', 'vram'])
  const gttText = await runQuiet('rocm-smi', ['--showmeminfo', 'gtt'])
  if (!vramText && !gttText) return null
  const dedicated = (pickBytes(vramText, 'VRAM Total Memory') ?? 0)
    - (pickBytes(vramText, 'VRAM Total Used Memory') ?? 0)
  const shared = (pickBytes(gttText, 'GTT Total Memory') ?? 0)
    - (pickBytes(gttText, 'GTT Total Used Memory') ?? 0)
  if (dedicated <= 0 && shared <= 0) return null
  const productText = await runQuiet('rocm-smi', ['--showproductname'])
  const model = /Card model:\s*(.+)/.exec(productText)?.[1]?.trim()
  const system = await systemBudgetMiB()
  // On an integrated part the carve-out is a token 512 MiB and the real pool is
  // GTT, which is the same RAM the kernel hands out — so the smaller of the two
  // is the honest figure. Promising the sum would double-count.
  const budgetMiB = Math.min(Math.round((dedicated + shared) / 1024 ** 2), system.freeMiB)
  if (budgetMiB <= 0) return null
  return {
    vramMiB: budgetMiB,
    freeMiB: budgetMiB,
    source: 'rocm-smi',
    name: model ?? 'AMD GPU',
    backend: shared > dedicated ? 'vulkan' : 'rocm',
  }
}

/** Everything the budget engine needs to know about this machine. */
async function detectHardware() {
  if (process.platform === 'darwin') {
    const system = await systemBudgetMiB()
    // Apple silicon shares one pool between CPU and GPU, so the budget is a
    // slice of system RAM rather than a dedicated VRAM figure. 0.65 of total
    // keeps the desktop responsive and still fits a 7B in q4 on 16 GB.
    const budgetMiB = Math.max(1024, Math.round(system.totalMiB * 0.65))
    return {
      vramMiB: budgetMiB,
      freeMiB: Math.min(budgetMiB, system.freeMiB),
      source: 'unified-memory',
      name: process.arch === 'arm64' ? 'Apple Silicon' : 'Mac',
      backend: 'metal',
    }
  }
  const nvidia = await runQuiet('nvidia-smi', [
    '--query-gpu=name,memory.total,memory.free',
    '--format=csv,noheader,nounits',
  ])
  if (nvidia.trim()) {
    const [name, total, free] = nvidia.trim().split('\n')[0].split(',').map((s) => s.trim())
    const totalMiB = Number.parseInt(total, 10)
    if (Number.isFinite(totalMiB) && totalMiB > 0) {
      const freeMiB = Number.parseInt(free, 10)
      return {
        vramMiB: totalMiB,
        freeMiB: Number.isFinite(freeMiB) ? freeMiB : null,
        source: 'nvidia-smi',
        name: name || 'NVIDIA GPU',
        backend: 'cuda',
      }
    }
  }
  const amd = await detectAmdBudget()
  if (amd) return amd
  const system = await systemBudgetMiB()
  return {
    vramMiB: system.freeMiB,
    freeMiB: system.freeMiB,
    source: 'system-ram',
    name: 'CPU',
    backend: 'cpu',
  }
}

/** Budget in MiB, kept for callers that only need the number. */
async function detectVramMiB() {
  const hardware = await detectHardware()
  return hardware?.vramMiB ?? null
}

/**
 * Optional flags that older llama-server builds reject outright.
 *
 * Every group here is a speed or formatting preference: dropping it costs
 * something (flash attention, a smaller KV cache, the thinking switch) but the
 * server still answers. Nothing required to serve — model, ctx-size, port —
 * may ever appear here.
 */
const OPTIONAL_FLAG_GROUPS = [
  { name: '--flash-attn', flags: ['--flash-attn', '-fa'], value: true },
  { name: '--cache-type', flags: ['--cache-type-k', '-ctk', '--cache-type-v', '-ctv'], value: true },
  { name: '--reasoning', flags: ['--reasoning'], value: true },
  { name: '--jinja', flags: ['--jinja'], value: false },
]

/** Remove one optional group (and its value) from a command line. */
const removeGroup = (input, group) => {
  const out = []
  for (let i = 0; i < input.length; i += 1) {
    if (group.flags.includes(String(input[i]))) {
      if (group.value && i + 1 < input.length) i += 1
      continue
    }
    out.push(input[i])
  }
  return out
}

/**
 * The next command line to try after a build rejected one.
 *
 * llama-server names the offending flag ("unknown argument: --reasoning"), so
 * drop exactly that group instead of walking a fixed list: a build that only
 * lost the thinking switch should not also lose flash attention and the q4_0
 * KV cache, which cost real speed. When the log does not name one, fall back to
 * dropping the first optional group still present.
 *
 * Returns null when nothing optional is left: further attempts would be the
 * same command line failing the same way.
 */
export const nextAttempt = (argv, dropped = [], log = '') => {
  const list = Array.isArray(argv) ? argv : []
  const have = new Set(list.map((one) => String(one)))
  const gone = new Set(Array.isArray(dropped) ? dropped : [])
  const present = (group) => group.flags.some((flag) => have.has(flag))
  // The log is appended across attempts, so the newest rejection is the one
  // that matters: taking the first match would keep re-dropping the flag that
  // failed two attempts ago.
  const hits = [...String(log ?? '').matchAll(/unknown (?:argument|value for)[:\s]+(--?[\w-]+)/gi)]
  const named = hits.length ? hits[hits.length - 1][1] : ''
  const target = OPTIONAL_FLAG_GROUPS.find((group) => present(group) && group.flags.includes(named))
    ?? OPTIONAL_FLAG_GROUPS.find((group) => present(group) && !gone.has(group.name))
  if (!target) return null
  return { argv: removeGroup(list, target), dropped: [...gone, target.name] }
}

/**
 * llama-server fails in a handful of recognisable ways, and its own message is
 * three screens of ggml noise. Turn the tail into one sentence a user can act on.
 */
export const explainServerLog = (text) => {
  const body = String(text ?? '')
  const code = (pattern) => pattern.test(body)
  if (code(/unknown argument|invalid argument|unknown value for|error: (unknown|invalid) (argument|value)|unrecognized option/i)) {
    return {
      code: 'args',
      hint: '这个 llama-server 不认识插件给的参数（多半是版本太旧）。用面板里的「下载运行时」装内置版本，或把 serverExe 指到较新的 llama.cpp 构建。',
    }
  }
  if (code(/address already in use|failed to bind|EADDRINUSE/i)) {
    return { code: 'port_busy', hint: '端口被别人占了（常见于上次残留的 llama-server）。停掉占用进程，或删掉这个模型重新添加以换一个端口。' }
  }
  if (code(/no such device|failed to initialize|failed to load (vulkan|cuda|rocm)|no CUDA|no Vulkan|ggml_vulkan|ggml_cuda/i)) {
    return { code: 'backend', hint: 'GPU 后端初始化失败：换一个 backend（配置里 backend: cpu / vulkan），或先确认显卡驱动装好（vulkaninfo / nvidia-smi）。' }
  }
  if (code(/out of memory|failed to allocate|not enough memory|ggml_backend_alloc/i)) {
    return { code: 'memory', hint: '显存或内存不够：把上下文调小、KV 换成 q4_0，或用 vramOverrideMiB 手动压低预算。' }
  }
  if (code(/failed to load model|error loading model|unknown model architecture|unsupported model/i)) {
    return { code: 'model', hint: '模型文件读不了：可能下坏了（体积对不上）或者是 llama.cpp 还不支持的架构。重下一个，或换个量化版本。' }
  }
  return { code: '', hint: '' }
}
/**
 * Last lines of a log file, capped by bytes: a model that has been running for
 * days leaves a log far bigger than anything worth pasting into an issue.
 */
export async function tailLog(file, lines = 60, maxBytes = 256 * 1024) {
  let handle = null
  try {
    handle = await open(file, 'r')
    const { size } = await handle.stat()
    const length = Math.min(size, maxBytes)
    const buffer = Buffer.alloc(length)
    await handle.read(buffer, 0, length, size - length)
    let body = buffer.toString('utf8')
    // The window starts at an arbitrary byte, so the first line is usually a
    // fragment; drop it rather than show half a line (and half a UTF-8 char).
    if (size > length) {
      const cut = body.indexOf('\n')
      if (cut >= 0) body = body.slice(cut + 1)
    }
    return body.split('\n').slice(-lines).join('\n')
  } catch {
    return ''
  } finally {
    if (handle) await handle.close().catch(() => {})
  }
}

// Advice that depends on what the report actually says: a Windows user with no
// PowerShell needs a different next step than a Linux user whose backend fell
// back to CPU. Pure so the order and wording stays testable.
export function diagnoseNextSteps(input = {}) {
  const { platform = process.platform, serverExeFound = true, hardware = {}, models = [], provider = null } = input
  const steps = []
  if (!serverExeFound) {
    steps.push('没有找到 llama-server：在面板点「下载运行时」，或在仓库目录执行 `bash install.sh`（Windows 用 Git Bash），也可以 `export LLAMA_SERVER=/绝对路径/llama-server`')
    if (platform === 'win32') {
      steps.push('Windows 解压靠 PowerShell 的 Expand-Archive；没有 PowerShell 就手动解压 `llama-*-bin-win-*-x64.zip`，把 `llama-server.exe` 和同目录 DLL 一起放进 <模型目录>/bin')
    }
    if (platform === 'linux') {
      steps.push('Linux 下载成功但启动报缺库：装 `libvulkan1` + `mesa-vulkan-drivers`（Vulkan），或跑 `ldd llama-server | grep not.found` 看缺哪个')
    }
  }
  if (!models.length) {
    steps.push('还没有模型：在「市场」标签挑一个（Qwen3-0.6B 最小，约 400 MB），或执行 `bash install.sh --model qwen3-1.7b`')
  }
  if (models.length === 1 && !models[0].running) {
    steps.push('唯一的模型正停着：点模型卡片上的「启动」；起不来的原因看上面的日志段')
  } else if (models.length > 1 && models.every((m) => !m.running)) {
    steps.push(`${models.length} 个模型都停着：点模型卡片上的「启动」；起不来的原因看上面每个模型的日志段`)
  }
  if ((hardware.backend ?? '') === 'cpu' && platform !== 'darwin') {
    steps.push('当前按 CPU 预算推荐参数：有独立显卡时把配置里的 `backend` 改成 `cuda`（NVIDIA）或 `vulkan`（AMD/Intel）')
  }
  if (provider && provider.ok === false) {
    steps.push(`模型选择器没接上：${provider.error}。重启 DSH 客户端后仍失败，请把这份报告贴到 issue`)
  }
  const budget = Number(hardware.vramMiB ?? 0)
  if (budget > 0 && budget < 2048) {
    steps.push(`可用预算只有约 ${Math.round(budget)} MiB：把上下文降到 8192、KV 选 q4_0，否则加载阶段就会失败`)
  }
  if (!steps.length) {
    steps.push('没有发现明显问题：如果只是回答慢，把这份报告连同输入/输出 tok/s 一起贴出来')
  }
  return steps
}

// Free space where the model will land. A statfs failure must not block the
// download (some filesystems and older Node builds throw here), so it reports
// Infinity and lets the write itself decide.
async function diskFreeBytes(dir) {
  try {
    const info = await statfs(dir)
    return Number(info.bavail) * Number(info.bsize)
  } catch {
    return Number.POSITIVE_INFINITY
  }
}

// The 402 body is the only thing a customer sees when the money runs out, so it
// carries the seller's own top-up instructions instead of a generic "充值".
export function saleBrokeHint(balance, topupNote = '') {
  const head = `余额不足：${Number(balance ?? 0).toFixed(6)} 积分`
  const note = String(topupNote ?? '').trim()
  return note ? `${head}。充值方式：${note}` : `${head}。请联系卖家充值后重试`
}

// A seller writes `local/*` or `qwen3*`, not a software licence: plain
// equality would silently lock a key out of every model it was meant to reach.
export function saleModelMatch(patterns, names) {
  const list = (Array.isArray(patterns) ? patterns : []).map((p) => String(p ?? '').trim()).filter(Boolean)
  if (!list.length) return true
  const haystack = (Array.isArray(names) ? names : []).map(String)
  return list.some((pattern) => {
    if (pattern === '*') return true
    if (!pattern.includes('*')) return haystack.includes(pattern)
    const rx = new RegExp('^' + pattern.split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$')
    return haystack.some((name) => rx.test(name))
  })
}
/**
 * Command line of one live pid, or null when it cannot be read.
 *
 * Used to prove a surviving process is ours before killing it. Null is a
 * distinct answer from "not ours": without a command line there is no evidence
 * either way, so the caller must leave the process and its record intact.
 */
async function readCmdline(pid) {
  try {
    if (process.platform === 'linux') {
      const raw = await readFile(`/proc/${pid}/cmdline`, 'utf8')
      const text = raw.split('\0').join(' ').trim()
      return text || null
    }
    if (process.platform === 'win32') {
      const { stdout } = await execFileAsync(
        'powershell',
        ['-NoProfile', '-Command',
         `(Get-CimInstance Win32_Process -Filter "ProcessId=${pid}").CommandLine`],
        { timeout: 8000, windowsHide: true },
      )
      return String(stdout).trim() || null
    }
    const { stdout } = await execFileAsync('ps', ['-p', String(pid), '-o', 'command='], { timeout: 8000 })
    return String(stdout).trim() || null
  } catch {
    return null
  }
}

/**
 * Find llama-server: the configured path, then $LLAMA_SERVER, then the managed
 * `bin` directory beside the model store, then every PATH entry.
 *
 * A machine-wide install therefore needs no configuration at all, which is the
 * difference between a plugin that works on first launch and one that fails
 * with "找不到 llama-server". Null means genuinely absent.
 */
function resolveServerExe(cfg, storeDir) {
  const exe = process.platform === 'win32' ? 'llama-server.exe' : 'llama-server'
  const candidates = []
  if (cfg.serverExe) candidates.push(cfg.serverExe)
  if (process.env.LLAMA_SERVER) candidates.push(process.env.LLAMA_SERVER)
  candidates.push(join(storeDir, 'bin', exe))
  for (const dir of String(process.env.PATH ?? '').split(delimiter)) {
    if (dir) candidates.push(join(dir, exe))
  }
  for (const candidate of candidates) {
    try {
      if (existsSync(candidate)) return candidate
    } catch {
      /* an unreadable PATH entry is not an error */
    }
  }
  return null
}

/** True when the path names a file this plugin will accept. */
function isModelFile(name) {
  return MODEL_EXTENSIONS.includes(extname(name).toLowerCase())
}

/**
 * Register the plugin.
 * @param ctx - Host Context.
 * @param config - Row config from `cordis.patch.yml`.
 */
export function apply(ctx, config = {}) {
  const cfg = { ...DEFAULTS, ...config }

  const storeDir = join(process.env.DSH_HOME ?? process.cwd(), cfg.modelsDir)
  const storeFile = join(storeDir, 'models.json')

  const load = () => readJson(storeFile, { models: [], currentId: null })
  const save = (state) => {
    mkdirSync(storeDir, { recursive: true })
    // 0600: the store holds per-model LAN API keys, and the default 0644 made
    // them world-readable on a shared machine.
    writeJson(storeFile, state, 0o600)
  }

  // ---- model downloads ------------------------------------------------

  /**
   * Live downloads, keyed by alias.
   *
   * The HTTP request returns at once and the panel polls `catalog` for
   * progress: a 2.5 GB model must not hold an open request open for minutes.
   * A failed attempt leaves its `.part` in place so the next one resumes.
   */
  const downloads = new Map()

  /** Progress of the last runtime install; one at a time. */
  let runtimeJob = null

  /** Progress of the last one-click trial; one at a time. */
  let quickstartJob = null

  /**
   * Why a model could not be written into the host's provider list, per model.
   *
   * `start` hands this back to whoever called it, but the panel redraws long
   * after that reply is gone, so the reason also has to live somewhere
   * `status` can read. Otherwise the only sign of failure is a model that
   * never shows up in the picker.
   */
  const providerIssues = new Map()

  const noteProvider = (model, result) => {
    if (result?.ok) providerIssues.delete(model.id)
    else providerIssues.set(model.id, String(result?.error ?? '未知原因'))
    return result
  }

  /**
   * Can this profile accept a provider at all?
   *
   * A host that renames or drops the `llm-pi-ai` row turns registration into a
   * silent no-op. Asking this on every status poll lets the panel say that out
   * loud instead of showing a model that will never reach the picker.
   */
  const providerHost = () => {
    const editor = ctx.get('configEditor')
    if (!editor) {
      return { ok: false, error: '这个 profile 没有配置编辑器（configEditor 服务为空）' }
    }
    const target = editor.entries().find((entry) => entry.options?.id === 'llm-pi-ai')
    if (!target) {
      return { ok: false, error: '宿主里没有 llm-pi-ai 配置行，模型只能通过它的 /v1 地址直接调用' }
    }
    return { ok: true }
  }

  /** Depth-first search for llama-server inside an extracted release tree. */
  const findRuntimeBin = async (root, depth = 3) => {
    const exe = process.platform === 'win32' ? 'llama-server.exe' : 'llama-server'
    const queue = [{ dir: root, level: 0 }]
    while (queue.length) {
      const { dir, level } = queue.shift()
      let names = []
      try {
        names = await readdir(dir)
      } catch {
        continue
      }
      if (names.includes(exe)) return join(dir, exe)
      if (level >= depth) continue
      for (const name of names) {
        if (name.startsWith('.')) continue
        const child = join(dir, name)
        try {
          if (!(await stat(child)).isDirectory()) continue
        } catch {
          continue
        }
        queue.push({ dir: child, level: level + 1 })
      }
    }
    return null
  }

  /**
   * Download and unpack a llama.cpp release next to the models.
   *
   * This is what makes a bare plugin install usable: without it the panel can
   * only report "找不到 llama-server" and ask the user to build one. The binary
   * lands in `<modelsDir>/bin`, exactly where resolveServerExe() looks first,
   * so nothing else has to be configured afterwards.
   */
  const installRuntime = (args = {}) => {
    if (runtimeJob?.state === 'running') return { ok: true, already: true }
    const platform = process.platform
    const arch = process.arch === 'arm64' ? 'arm64' : 'x64'
    const controller = new AbortController()
    const job = {
      state: 'running',
      stage: '准备',
      file: '',
      url: '',
      backend: '',
      received: 0,
      total: 0,
      error: '',
      version: '',
      path: '',
      controller,
    }
    runtimeJob = job
    void (async () => {
      try {
        const hardware = await detectHardware()
        const chosen = String(args.backend ?? '').trim()
        const backend = runtimeBackend(
          chosen || (cfg.backend === 'auto' ? hardware?.backend : cfg.backend),
          platform,
        )
        job.backend = backend || 'cpu'
        const build = String(cfg.llamaBuild || RUNTIME_BUILD).trim() || RUNTIME_BUILD
        job.stage = '查找构建'
        const asset = await resolveRuntimeAsset(build, platform, arch, backend)
        job.file = asset.name
        const dir = join(storeDir, '.runtime')
        const outDir = join(dir, 'extract')
        mkdirSync(dir, { recursive: true })
        const archive = join(dir, asset.name)
        const part = `${archive}.part`
        job.stage = '下载'
        let lastError = ''
        let downloaded = false
        for (const url of [...(asset.url ? [asset.url] : []), ...runtimeUrls(build, asset.name)]) {
          job.url = url
          try {
            await fetchInto(url, part, { bytes: 0 }, job)
            downloaded = true
            break
          } catch (error) {
            if (controller.signal.aborted) throw error
            lastError = String(error?.message ?? error)
          }
        }
        if (!downloaded) throw new Error(`下载失败：${lastError || '所有镜像都失败了'}`)
        await rename(part, archive)
        job.stage = '解包'
        await rm(outDir, { recursive: true, force: true })
        mkdirSync(outDir, { recursive: true })
        if (/\.zip$/i.test(asset.name)) {
          if (process.platform === 'win32') {
            await execFileAsync(
              'powershell',
              ['-NoProfile', '-Command',
               `Expand-Archive -LiteralPath '${archive}' -DestinationPath '${outDir}' -Force`],
              { timeout: 600000, windowsHide: true },
            )
          } else {
            await execFileAsync('unzip', ['-o', '-q', archive, '-d', outDir], { timeout: 600000 })
          }
        } else {
          await execFileAsync('tar', ['-xzf', archive, '-C', outDir], { timeout: 600000 })
        }
        const found = await findRuntimeBin(outDir)
        if (!found) throw new Error('压缩包里没有 llama-server')
        job.stage = '安装'
        const binDir = join(storeDir, 'bin')
        mkdirSync(binDir, { recursive: true })
        const target = join(binDir, basename(found))
        // The shared libraries must travel with the binary: a release tarball
        // links libggml* relatively, so copying only the executable yields a
        // binary that cannot start.
        const libNames = new Set()
        for (const from of [dirname(found), join(dirname(found), '..')]) {
          let names = []
          try {
            names = await readdir(from)
          } catch {
            continue
          }
          for (const name of names) {
            if (name === basename(found) || /\.(so(\.\d+)*|dylib|dll)$/i.test(name)) libNames.add(join(from, name))
          }
        }
        for (const file of libNames) await copyFile(file, join(binDir, basename(file)))
        await chmod(target, 0o755)
        job.stage = '校验'
        // llama-server prints its banner on stderr, so both streams are read.
        const version = await execFileAsync(target, ['--version'], { timeout: 60000 })
        job.version = String(version.stdout || version.stderr || '').trim().split('\n')[0]
        job.path = target
        job.state = 'done'
        await unlink(archive).catch(() => {})
        await unlink(part).catch(() => {})
        await rm(outDir, { recursive: true, force: true })
      } catch (error) {
        job.state = controller.signal.aborted ? 'cancelled' : 'error'
        job.error = String(error?.message ?? error)
      }
    })()
    return { ok: true }
  }

  /** Stream one URL into `part`, resuming from whatever is already there. */
  const fetchInto = async (url, part, entry, job) => {
    let offset = 0
    if (existsSync(part)) offset = (await stat(part)).size
    if (entry.bytes > 0 && offset > entry.bytes) {
      // A truncated or foreign file: start over rather than append garbage.
      await unlink(part).catch(() => {})
      offset = 0
    }

    const headers = offset > 0 ? { range: `bytes=${offset}-` } : {}
    const res = await fetch(url, { headers, redirect: 'follow', signal: job.controller.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    // 206 means the range was honoured; 200 with a Range header means the
    // server ignored it and is resending from byte zero.
    const append = offset > 0 && res.status === 206
    if (!append) offset = 0

    job.received = offset
    const sink = createWriteStream(part, { flags: append ? 'a' : 'w' })
    try {
      for await (const chunk of Readable.fromWeb(res.body)) {
        job.received += chunk.length
        if (!sink.write(chunk)) await new Promise((resolve) => sink.once('drain', resolve))
      }
    } finally {
      await new Promise((resolve, reject) => sink.end((error) => (error ? reject(error) : resolve())))
    }
  }

  /**
   * Download one model file, then register it.
   *
   * `entry` is a catalog row or an arbitrary Hugging Face file:
   * `{ alias, repo, file, bytes }`. `bytes` may be 0 when the API publishes no
   * size for that file (repos built from a script often omit it), in which case
   * the length check is skipped rather than guessed.
   */
  const downloadEntry = (entry) => {
    if (!entry?.repo || !entry?.file) return { ok: false, error: '缺少仓库或文件名' }
    const alias = entry.alias ?? `${entry.repo}/${entry.file}`
    const live = downloads.get(alias)
    if (live && live.state === 'running') return { ok: true, already: true }

    const name = basename(entry.file)
    const target = join(storeDir, name)
    if (existsSync(target)) return { ok: false, error: '这个模型已经下载过了' }

    const mirrors = rotateMirrors(mirrorUrls(entry.repo, entry.file), Number(entry.mirror) || 0)
    const job = {
      alias,
      file: name,
      total: entry.bytes ?? 0,
      received: 0,
      state: 'running',
      error: '',
      url: '',
      mirrors,
      mirrorIndex: Number(entry.mirror) || 0,
      // Every failed attempt is kept: "HTTP 403 from hf-mirror.com" tells the
      // user to pick another mirror, "体积不符" tells them the CDN served HTML.
      attempts: [],
      freeMiB: 0,
      controller: new AbortController(),
    }
    downloads.set(alias, job)
    mkdirSync(storeDir, { recursive: true })

    // Detached from the request that started it; progress lives in `downloads`.
    void (async () => {
      const part = `${target}.part`
      let lastError = ''
      try {
        const free = await diskFreeBytes(storeDir)
        job.freeMiB = Math.round(free / 1024 / 1024)
        if (!enoughDisk(free, entry.bytes)) {
          job.state = 'error'
          job.error = `磁盘空间不足：需要约 ${Math.ceil((Number(entry.bytes) * 1.1) / 1024 / 1024)} MiB，可用 ${job.freeMiB} MiB`
          return
        }
        for (const url of job.mirrors) {
          job.url = url
          try {
            await fetchInto(url, part, entry, job)
            if (entry.bytes > 0) {
              const size = (await stat(part)).size
              if (size !== entry.bytes) {
                throw new Error(`体积不符：期望 ${entry.bytes}，实得 ${size}`)
              }
            }
            await rename(part, target)
            job.received = entry.bytes || job.received
            // Registering reuses `add`, so a downloaded model gets the same
            // port allocation, launch derivation and provider row as a
            // hand-picked file.
            const added = await dispatch({ op: 'add', path: target })
            job.registered = Boolean(added?.ok)
            if (!added?.ok) job.error = added?.error ?? '登记失败'
            job.modelId = added?.id ?? null
            // `done` means the file is on disk *and* registered. Setting it
            // before the add let a caller that watches this job add the same
            // file again, which produced a second record and two provider rows
            // for one model.
            job.state = 'done'
            return
          } catch (error) {
            if (job.controller.signal.aborted) {
              job.state = 'cancelled'
              job.error = '已取消'
              return
            }
            lastError = String(error?.message ?? error)
            job.attempts.push({ url, error: lastError })
            job.lastUrl = url
          }
        }
        job.state = 'error'
        job.error = lastError || '所有镜像都失败了'
      } catch (error) {
        job.state = 'error'
        job.error = String(error?.message ?? error)
      }
    })()

    return { ok: true, file: name, total: job.total }
  }

  /** Download one built-in catalog alias. */
  const downloadModel = (alias, mirror = 0) => {
    const entry = CATALOG.find((item) => item.alias === alias)
    if (!entry) return { ok: false, error: `未知模型：${alias}` }
    return downloadEntry({ ...entry, mirror })
  }

  /**
   * One-click trial: make this machine able to answer, with no prior setup.
   *
   * Every step is the same code path the individual buttons use — fetch the
   * runtime, download the smallest catalog model, register it, start it — so a
   * machine that survives this trial will survive those buttons too. The work
   * runs in the background and the panel follows it through `status`: a 400 MB
   * download must not hold an HTTP request open, and the request that started
   * it returns as soon as the job exists.
   */
  const quickstart = (args = {}) => {
    if (quickstartJob?.state === 'running') {
      return { ok: true, already: true, alias: quickstartJob.alias }
    }
    const alias = String(args.alias || 'qwen3-0.6b')
    const entry = CATALOG.find((item) => item.alias === alias)
    if (!entry) return { ok: false, error: `未知模型：${alias}` }

    const job = {
      state: 'running',
      stage: '准备',
      alias,
      received: 0,
      total: entry.bytes,
      error: '',
      modelId: null,
      port: null,
    }
    quickstartJob = job
    const step = (stage) => {
      job.stage = stage
    }

    void (async () => {
      try {
        step('检查运行时')
        if (!resolveServerExe(cfg, storeDir)) {
          step('下载 llama.cpp 运行时')
          await installRuntime({})
          if (!resolveServerExe(cfg, storeDir)) {
            throw new Error(runtimeJob?.error || '装完运行时仍然找不到 llama-server')
          }
        }

        const target = join(storeDir, basename(entry.file))
        let model = load().models.find((m) => m.path === target)

        let size = 0
        try {
          size = (await stat(target)).size
        } catch {
          size = 0
        }

        if (!model && !size) {
          step(`下载 ${entry.file}`)
          const started = downloadModel(alias)
          if (!started?.ok) throw new Error(started?.error ?? '下载失败')
          // Follow the download through the same map the market tab reads.
          // Resolving on a state change instead of a fixed timeout keeps a
          // slow mirror from being read as a failure.
          for (;;) {
            const live = downloads.get(alias)
            if (live) {
              job.received = live.received ?? 0
              job.total = live.total || job.total
              if (live.state === 'running') {
                await new Promise((resolve) => setTimeout(resolve, 1000))
                continue
              }
              if (live.state === 'error') throw new Error(live.error || '下载失败')
              if (live.state === 'cancelled') throw new Error('下载已取消')
            }
            break
          }
        }

        // The download registers what it fetched on its own, so look again
        // before adding: a second `add` for the same path only produces a
        // "already in the list" error.
        if (!model) model = load().models.find((m) => m.path === target)

        if (!model) {
          step('登记模型')
          const added = await dispatch({ op: 'add', path: target })
          if (!added?.ok) throw new Error(added?.error ?? '登记失败')
          model = load().models.find((m) => m.id === added.id)
          if (!model) throw new Error('登记后找不到这个模型')
        }

        job.modelId = model.id
        step('启动模型')
        const started = await start(load(), model.id)
        if (!started.ok) throw new Error(started.error)
        job.port = started.port
        job.state = 'done'
        job.stage = started.registered
          ? '完成：模型已启动并接入模型选择器'
          : `模型已启动，但自动接入失败：${started.registerError}`
      } catch (error) {
        job.state = 'error'
        job.stage = '失败'
        job.error = String(error?.message ?? error)
      }
    })()

    return { ok: true, alias, started: true }
  }

  /** Search Hugging Face for GGUF repositories (mirror-first). */
  const hfSearch = async (args) => {
    const query = String(args.query ?? '').trim()
    const limit = Math.min(Math.max(Number(args.limit) || 20, 1), 50)
    const sorts = ['downloads', 'likes', 'lastModified', 'trendingScore']
    const sort = sorts.includes(args.sort) ? args.sort : 'downloads'
    const params = new URLSearchParams({ limit: String(limit), sort, direction: '-1', filter: 'gguf' })
    if (query) params.set('search', query)
    if (args.author) params.set('author', String(args.author))
    const payload = await hfApiGet(cfg, `/api/models?${params.toString()}`)
    const results = (Array.isArray(payload) ? payload : []).map((item) => ({
      repo: item.id,
      downloads: item.downloads ?? 0,
      likes: item.likes ?? 0,
      pipeline: item.pipeline_tag ?? '',
      updated: item.lastModified ?? '',
    }))
    return { ok: true, query, sort, results }
  }

  /** GGUF files inside one repository, with the byte size the API reports. */
  const hfFiles = async (args) => {
    const repo = String(args.repo ?? '').trim()
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return { ok: false, error: '仓库格式应为 owner/name' }
    const data = await hfApiGet(cfg, `/api/models/${repo}?blobs=true`)
    const files = (data.siblings ?? [])
      .filter((sibling) => /\.gguf$/i.test(sibling.rfilename ?? ''))
      .map((sibling) => ({ file: sibling.rfilename, bytes: sibling.size ?? 0 }))
      .sort((a, b) => a.file.localeCompare(b.file))
    return {
      ok: true,
      repo: data.id ?? repo,
      gated: Boolean(data.gated) || data.gated === 'auto' || data.gated === 'manual',
      isPrivate: Boolean(data.private),
      files,
    }
  }

  /** Catalog with per-entry download state, plus the mirror order in use. */
  const catalogView = async () => {
    const onDisk = new Set()
    try {
      for (const name of await readdir(storeDir)) onDisk.add(name)
    } catch {
      // A missing store directory simply means nothing is downloaded yet.
    }
    const state = load()
    const registered = new Set(state.models.map((m) => basename(m.path)))
    return {
      ok: true,
      modelsDir: storeDir,
      mirrors: mirrorUrls('OWNER/REPO', 'FILE'),
      entries: CATALOG.map((entry) => {
        const live = downloads.get(entry.alias)
        return {
          alias: entry.alias,
          repo: entry.repo,
          file: entry.file,
          bytes: entry.bytes,
          note: entry.note,
          tag: CATALOG_TAGS[noteSuffix(entry.note)] ?? '',
          downloaded: onDisk.has(entry.file),
          registered: registered.has(entry.file),
          progress: live
            ? {
                state: live.state,
                received: live.received,
                total: live.total,
                error: live.error,
                url: live.url,
                attempts: live.attempts ?? [],
                mirrors: live.mirrors ?? [],
                freeMiB: live.freeMiB ?? 0,
              }
            : null,
        }
      }),
      // Arbitrary Hugging Face downloads are not catalog rows, so their live
      // state is reported separately and the client joins on the alias.
      jobs: [...downloads.values()].map((job) => ({
        alias: job.alias,
        state: job.state,
        received: job.received,
        total: job.total,
        error: job.error,
        url: job.url,
        lastUrl: job.lastUrl ?? '',
        attempts: job.attempts ?? [],
        mirrors: job.mirrors ?? [],
        mirrorIndex: job.mirrorIndex ?? 0,
        freeMiB: job.freeMiB ?? 0,
      })),
    }
  }

  // ---- process control ------------------------------------------------

  /** Live children keyed by model id. Only these may be killed. */
  const running = new Map()

  /** Why the last launch-parameter derivation failed, per model id. */
  const launchFailures = new Map()

  /** Restart bookkeeping per model id: { count, first } inside one window. */
  const restartLog = new Map()

  /**
   * Bring a model back after it died on its own.
   *
   * Deliberate stops (and a start that never became ready) set `proc.dshStop`,
   * so they never reach here. The attempt count lives in `restartLog` and is
   * cleared by a successful start, which is what separates "the driver
   * hiccuped once" from "this build cannot load this model".
   */
  const scheduleRestart = (id) => {
    const state = load()
    if (state.autoRestart === false || cfg.autoRestart === false) return
    const max = Number(state.autoRestartMax ?? cfg.autoRestartMax ?? 3)
    const plan = restartPlan(restartLog.get(id), max, Date.now())
    restartLog.set(id, { count: plan.count, first: plan.first })
    if (!plan.allowed) {
      state.restartStopped = { id, at: new Date().toISOString(), attempts: plan.count }
      save(state)
      return
    }
    const note = load()
    note.lastRestart = { id, at: new Date().toISOString(), attempt: plan.count, delay: plan.delay }
    save(note)
    const timer = setTimeout(() => {
      const fresh = load()
      if (!fresh.models.some((model) => model.id === id)) return
      void start(fresh, id, { fromRestart: true }).then((result) => {
        if (result?.ok) return
        const after = load()
        after.lastRestart = {
          id,
          at: new Date().toISOString(),
          attempt: plan.count,
          delay: plan.delay,
          error: result?.error ?? '',
        }
        save(after)
      })
    }, plan.delay)
    if (typeof timer.unref === 'function') timer.unref()
  }

  /** Launch configuration for one model: derived once, then remembered. */
  const launchParams = async (model, force = false) => {
    if (model.launch && !force) return model.launch
    const info = await readGguf(model.path)
    if (info.error) {
      launchFailures.set(model.id, info.error)
      return null
    }
    const hardware = await detectHardware()
    // A configured budget wins: on some drivers the probe is simply wrong, and
    // the user is the only one who knows what the card can hold.
    const vramMiB = cfg.vramOverrideMiB > 0 ? cfg.vramOverrideMiB : hardware?.vramMiB
    if (!vramMiB) {
      launchFailures.set(model.id, '探测不到可用的显存或内存预算')
      return null
    }

    // A vision projector only joins the launch when its width matches, so a
    // mismatched file in the same folder cannot silently corrupt output.
    //
    // `attachProjector` is per-model so the state is visible and switchable
    // after the preflight card is gone; the config value only seeds it.
    const wantProjector = model.attachProjector ?? cfg.attachProjector
    let mmproj = null
    let mmprojAvailable = null
    {
      const companions = await companionFiles(model.path, info)
      const usable = companions.projector.find((p) => p.matches)
      if (usable) {
        mmprojAvailable = usable.path
        if (wantProjector) mmproj = usable.path
      }
    }

    const projectorBytes = mmproj ? (await stat(mmproj).catch(() => ({ size: 0 }))).size : 0
    const plan = recommend(info, {
      vramMiB,
      reserveMiB: Math.min(RESERVE_MIB, Math.round(vramMiB * 0.2)),
      extraBytes: projectorBytes,
    })
    if (!plan.fitsEntirely || !plan.contextSize) {
      launchFailures.set(model.id, (plan.warnings ?? []).join(' '))
      return null
    }

    // Every value below reaches argv verbatim. A missing one produced
    // `--ctx-size undefined`, which llama-server reported as a parse error far
    // from the cause, so the values are validated here instead of trusted.
    const contextSize = Number(model.contextSize ?? plan.contextSize)
    const kvType = KV_TYPES.includes(plan.kvType) ? plan.kvType : 'f16'
    const requestedLayers = Number.isInteger(cfg.gpuLayers)
      ? cfg.gpuLayers
      : (cfg.backend === 'cpu' ? 0 : plan.gpuLayers)
    const gpuLayers = Number.isInteger(requestedLayers) && requestedLayers >= 0
      ? requestedLayers
      : info.layerCount
    if (!Number.isInteger(contextSize) || contextSize < 512) {
      launchFailures.set(model.id, '上下文大小缺失或过小，无法启动')
      return null
    }
    launchFailures.delete(model.id)
    return {
      contextSize,
      kvType,
      gpuLayers,
      mmproj,
      // Tiers are computed once and stored on the record: the client polls the
      // model list every few seconds and must not re-read a 6 GB header.
      tiers: plan.tiers ?? [],
      // Budget facts, kept so a custom value can be checked without re-reading
      // the file.
      maxContext: plan.maxContext ?? null,
      nativeContext: plan.nativeContext ?? null,
      kvBytesPerToken: plan.kvBytesPerToken ?? null,
      // A user preference, not a computed value: carry it across recomputes.
      disableThinking: model.disableThinking ?? model.launch?.disableThinking ?? false,
      // Active projector plus whatever exists on disk, so the panel can show
      // "off but available" instead of silently having no vision.
      mmproj,
      mmprojAvailable,
    }
  }

  /** Build the argv for one model. */
  const buildArgv = (model, launch, port) => {
    // Bind to loopback unless the user opened it to the LAN. The default keeps
    // a keyless server unreachable from other machines.
    const lan = Boolean(model.lanAccess)
    const host = lan ? '0.0.0.0' : '127.0.0.1'
    const apiKey = typeof model.apiKey === 'string' ? model.apiKey.trim() : ''

    const argv = [
      '--model', model.path,
      '--alias', model.id,
      '--n-gpu-layers', String(launch.gpuLayers ?? 99),
      '--ctx-size', String(launch.contextSize),
      '--flash-attn', 'on',
      '--cache-type-k', launch.kvType,
      '--cache-type-v', launch.kvType,
      '--threads', String(cfg.threads),
      '--jinja',
      '--host', host,
      '--port', String(port),
    ]
    // llama-server validates the Authorization header itself, so this is real
    // access control rather than a client-side convention.
    //
    // The key goes into a 0600 file, not argv: any local user can read
    // /proc/<pid>/cmdline, and `ps` must never print a credential.
    if (lan && apiKey) {
      try {
        const keyFile = join(storeDir, `server-${model.id}.keys`)
        writeFileSync(keyFile, `${apiKey}\n`, { encoding: 'utf8', mode: 0o600 })
        argv.push('--api-key-file', keyFile)
      } catch {
        argv.push('--api-key', apiKey)
      }
    }
    // Device pinning and escape hatches for backends this plugin does not
    // model; empty entries are skipped so the default argv stays minimal.
    if (typeof cfg.device === 'string' && cfg.device.trim()) {
      argv.push('--device', cfg.device.trim())
    }
    for (const extra of Array.isArray(cfg.extraArgs) ? cfg.extraArgs : []) {
      if (typeof extra === 'string' && extra.trim()) argv.push(extra.trim())
    }
    if (launch.mmproj && existsSync(launch.mmproj)) argv.push('--mmproj', launch.mmproj)
    // The effort levels only nudge the model with a sentence of prompt text it
    // is free to ignore; this flag is the one hard switch. It lives on the
    // server because the chat template rejects any value it does not know, and
    // the "off" level name cannot survive the config editor's YAML round-trip.
    //
    // Read both places: a cached launch object can lag behind the record, and
    // the record is what the user actually toggled.
    const disableThinking = launch.disableThinking ?? model.disableThinking ?? false
    if (disableThinking) argv.push('--reasoning', 'off')
    return argv
  }

  /** Kill a child and everything it started. */
  const killTree = (pid) => {
    try {
      if (process.platform === 'win32') {
        spawn('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
        return
      }
      // The child is spawned detached, so it leads its own process group: kill
      // the group, not just the leader. llama-server keeps worker threads and
      // child helpers that otherwise survive and hold the port open.
      try {
        process.kill(-pid, 'SIGTERM')
      } catch {
        process.kill(pid, 'SIGTERM')
      }
      const hard = setTimeout(() => {
        try {
          process.kill(-pid, 'SIGKILL')
        } catch {
          /* gone already */
        }
      }, 5000)
      hard.unref?.()
    } catch {
      /* already gone */
    }
  }

  /** Snapshot of what is running right now. */
  const runningSnapshot = () => [...running.entries()].map(([id, entry]) => ({
    id,
    pid: entry.proc.pid,
    port: entry.port,
    model: entry.model,
    // The panel prints this; leaving it out rendered "undefined" next to pid.
    endpoint: `http://127.0.0.1:${entry.port}/v1`,
  }))

  /**
   * Drop entries whose process is gone.
   *
   * The `exit` handler covers a child that ends normally, but a process killed
   * from outside (Task Manager, a crash in a detached child, a reload that
   * outran its own cleanup) can leave the map pointing at a pid that no longer
   * exists. Reporting that as "running" sends the user to a dead endpoint.
   */
  const pruneRunning = () => {
    let removed = false
    for (const [id, entry] of [...running]) {
      let alive = true
      try {
        process.kill(entry.proc.pid, 0)
      } catch {
        alive = false
      }
      if (!alive) {
        running.delete(id)
        removed = true
      }
    }
    return removed
  }

  /**
   * Reclaim processes left behind by a previous session.
   *
   * A plugin restart drops the child handles but not the children, so the store
   * records each pid and its command line marker. Only a process whose command
   * line still carries our own marker is adopted as stale — anything else on
   * that port belongs to someone else.
   */
  const reclaimOrphans = async (state) => {
    const cleared = new Set()
    for (const model of state.models) {
      if (!model.runtime?.pid) continue
      const { pid, port } = model.runtime
      let alive = false
      try {
        process.kill(pid, 0)
        alive = true
      } catch {
        alive = false
      }
      if (alive) {
        const owner = Number(model.runtime.ownerPid ?? 0)
        if (owner && owner !== process.pid) {
          let ownerAlive = false
          try {
            process.kill(owner, 0)
            ownerAlive = true
          } catch {
            ownerAlive = false
          }
          // Its owner is still running: this is not an orphan, hands off.
          if (ownerAlive) continue
        }
        // Verify it is ours before touching it. Reading the command line used
        // to be a powershell-only call, so on Linux every orphan stayed alive
        // while its record was deleted — the process then held the port with
        // nothing left to find it by.
        const commandLine = await readCmdline(pid)
        if (commandLine === null) {
          // No evidence either way: keep the record so the next attempt can
          // still find this process. Deleting it would orphan it for good.
          continue
        }
        if (!commandLine.includes('llama-server') || !commandLine.includes(model.path)) {
          // Not ours: forget the record rather than leaving a wrong pid.
          cleared.add(model.id)
          continue
        }
        killTree(pid)
        // Wait for the port to be free instead of asking once with a 1 ms
        // budget, which only ever proved the answer was unknowable.
        if (port) {
          for (let i = 0; i < 20; i += 1) {
            if (await probePort(port)) break
            await new Promise((resolve) => setTimeout(resolve, 250))
          }
        }
      }
      cleared.add(model.id)
      // The model stays registered with its own port: on the next start it will
      // listen there again, so the picker entry remains valid.
    }
    if (!cleared.size) return
    // Re-read before writing: this pass can take seconds, and the snapshot it
    // started from is missing anything created since.
    const fresh = load()
    for (const model of fresh.models) if (cleared.has(model.id)) delete model.runtime
    save(fresh)
  }

  const start = async (state, id, options = {}) => {
    pruneRunning()
    const model = state.models.find((m) => m.id === id)
    if (!model) return { ok: false, error: '找不到这个模型' }
    if (running.has(id)) {
      return { ok: true, message: '已经在运行', port: running.get(id).port }
    }
    const serverExe = resolveServerExe(cfg, storeDir)
    if (!serverExe) {
      return {
        ok: false,
        error: '找不到 llama-server：请设置 serverExe、环境变量 LLAMA_SERVER，或把二进制放到 <模型目录>/bin/llama-server',
      }
    }
    if (!existsSync(model.path)) {
      return { ok: false, error: '模型文件不存在，可能已被移动' }
    }

    // One GPU cannot hold two loaded models at this size, so switching models
    // means replacing the running one. Doing that here keeps the menu honest:
    // the user picks a model, presses start, and gets exactly that model.
    const displaced = []
    for (const [otherId, entry] of [...running]) {
      if (otherId === id) continue
      killTree(entry.proc.pid)
      running.delete(otherId)
      const other = state.models.find((m) => m.id === otherId)
      if (other) delete other.runtime
      displaced.push(entry.port)
    }
    for (const port of displaced) {
      for (let i = 0; i < 30; i += 1) {
        if (!(await probePort(port))) break
        await new Promise((resolve) => setTimeout(resolve, 400))
      }
    }
    if (displaced.length) save(state)

    const launch = await launchParams(model)
    if (!launch) {
      return {
        ok: false,
        error: '这个模型放不进当前显存，或缺少必要的元数据，无法自动启动。',
      }
    }
    // The record is authoritative for a user preference; a stale cache must not
    // decide whether thinking is on.
    launch.disableThinking = model.disableThinking ?? launch.disableThinking ?? false

    // A model keeps one port for its whole life so its registered endpoint stays
    // valid across start/stop cycles.
    //
    // `exactPort` is used by a reload: the caller just stopped the previous
    // process and must reuse its port. Drifting to a free one there would start
    // a second server next to a dying first one, and the endpoint registered in
    // the catalog would point at neither.
    let port = model.port
    if (options.exactPort) {
      port = options.exactPort
      for (let i = 0; i < 20; i += 1) {
        if (!(await probePort(port))) break
        await new Promise((resolve) => setTimeout(resolve, 300))
      }
      if (await probePort(port)) {
        return { ok: false, error: `端口 ${port} 仍被占用，重启取消` }
      }
    } else if (!port || (await probePort(port))) {
      port = await findFreePort(cfg.portStart)
      if (port === null) return { ok: false, error: '找不到可用端口' }
      model.port = port
      save(state)
    }

    const logPath = join(storeDir, `server-${id}.log`)
    let stdio = ['ignore', 'ignore', 'ignore']
    let streams = []
    try {
      mkdirSync(storeDir, { recursive: true })
      const out = createWriteStream(logPath, { flags: 'a' })
      const err = createWriteStream(logPath, { flags: 'a' })
      await Promise.all([
        new Promise((r, j) => { out.once('open', r); out.once('error', j) }),
        new Promise((r, j) => { err.once('open', r); err.once('error', j) }),
      ])
      stdio = ['ignore', out, err]
      streams = [out, err]
    } catch {
      stdio = ['ignore', 'ignore', 'ignore']
    }

    // Older builds reject flags they do not know and exit before loading, which
    // used to surface as a 3000-line log and a dead button. Drop the group the
    // log names and try again: a stale binary still serves, and the panel says
    // which flags had to go.
    let argv = buildArgv(model, launch, port)
    let dropped = []
    let proc = null
    let ready = false
    let lastFailure = null
    for (let index = 0; index < 6; index += 1) {
      const child = spawn(serverExe, argv, {
        detached: true,
        windowsHide: true,
        stdio,
      })
      child.unref()
      proc = child

      // Only retire the entry this child owns. A reload stops the old process and
      // immediately records the new one under the same id, so an unguarded delete
      // here erases the replacement and the plugin then believes nothing runs.
      child.once('exit', () => {
        const current = running.get(id)
        const owned = Boolean(current && current.proc === child)
        if (owned) running.delete(id)
        // A deliberate stop, a rejected attempt, or a start that never became
        // ready is not a crash.
        if (!owned || child.dshStop) return
        // The record outlives the process, so the panel would keep claiming a
        // dead endpoint is live until the next start overwrites it.
        const fresh = load()
        const record = fresh.models.find((model) => model.id === id)
        if (record?.runtime) {
          delete record.runtime
          save(fresh)
        }
        scheduleRestart(id)
      })
      running.set(id, { proc: child, port, model: model.id })

      // Record before waiting: a crash during load must still be reclaimable.
      // ownerPid lets a second instance (a CLI, another window) tell a live
      // server apart from a real orphan: killing someone else's model is
      // worse than leaving a port busy.
      model.runtime = { pid: child.pid, port, ownerPid: process.pid, startedAt: Date.now() }
      if (dropped.length) model.runtime.dropped = dropped
      model.launch = launch
      // "The model I last started" is what autoStart should bring back, now that
      // the panel no longer offers a separate 设为当前 control.
      state.currentId = model.id
      save(state)

      // A server that died on its own command line never reaches /health, so the
      // wait must stop on exit instead of burning the whole startup timeout.
      ready = await waitReady(port, cfg.startupTimeoutMs, () => child.exitCode !== null)
      if (ready) break
      // Reported to the caller, not retried by the supervisor: a server that
      // never loads must not be restarted behind the user's back.
      child.dshStop = true
      killTree(child.pid)
      running.delete(id)
      delete model.runtime
      save(state)
      const tail = await tailLog(logPath, 40).catch(() => '')
      const why = explainServerLog(tail)
      lastFailure = { exited: child.exitCode, tail, why }
      if (why.code !== 'args') break
      const next = nextAttempt(argv, dropped, tail)
      if (!next) break
      ctx.logger?.info?.(`llama-server 不认识 ${next.dropped[next.dropped.length - 1]}，去掉后重试`)
      argv = next.argv
      dropped = next.dropped
    }

    if (!ready) {
      const { exited = null, tail = '', why = { hint: '', code: '' } } = lastFailure ?? {}
      return {
        ok: false,
        error: exited === null
          ? `等待 ${Math.round(cfg.startupTimeoutMs / 1000)} 秒仍未就绪，详见日志 ${logPath}`
          : `llama-server 启动后退出（code ${exited}），详见日志 ${logPath}`,
        hint: why.hint,
        reason: why.code,
        logTail: String(tail ?? '').slice(-1200),
      }
    }

    // Refresh the route: the model was registered at add time with an estimate,
    // and the real launch parameters are now known.
    // A server that reached /health resets the crash counter when a person
    // started it: that is a new incident. A supervisor restart must keep the
    // count, or a model that dies a second after loading is restarted forever.
    if (!options?.fromRestart) restartLog.delete(id)
    delete state.restartStopped
    const registration = noteProvider(model, await registerProvider(model, port, launch).catch((error) => ({
      ok: false,
      error: String(error?.message ?? error),
    })))

    return {
      ok: true,
      port,
      pid: proc.pid,
      // Flags the binary refused and the plugin removed to start anyway.
      dropped,
      endpoint: `http://127.0.0.1:${port}/v1`,
      logPath,
      launch,
      displaced: displaced.length,
      registered: registration.ok,
      registerError: registration.ok ? undefined : registration.error,
    }
  }

  const stop = async (state, id) => {
    const entry = running.get(id)
    const model = state.models.find((m) => m.id === id)
    if (!entry) {
      if (model) {
        delete model.runtime
        save(state)
      }
      return { ok: true, message: '当前未运行' }
    }
    // Deliberate: the supervisor must not bring this one back.
    entry.proc.dshStop = true
    killTree(entry.proc.pid)
    running.delete(id)
    if (model) {
      // The model stays registered: it keeps its menu entry and its port, so
      // selecting it again and pressing start is all it takes. The endpoint is
      // dead while stopped, which is why the switch is the only thing to touch.
      delete model.runtime
      save(state)
    }
    // Give the OS a moment, then confirm the port is free.
    for (let i = 0; i < 30; i += 1) {
      if (!(await probePort(entry.port))) break
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
    return { ok: true, message: '已停止' }
  }

  /**
   * Scan a directory for files that could belong to the same model.
   *
   * Filenames are only a hint: every candidate is confirmed by its GGUF
   * architecture, because users rename files and a wrong projector produces
   * garbled output rather than an obvious failure.
   */
  const companionFiles = async (mainPath, mainInfo) => {
    const dir = dirname(mainPath)
    const base = basename(mainPath)
    let names
    try {
      names = await readdir(dir)
    } catch {
      return { projector: [], shards: [], adapters: [], problems: [] }
    }

    const projector = []
    const shards = []
    const adapters = []
    const problems = []

    // Same model name without the `-0000N-of-0000M` suffix, for shard pairing.
    const stem = base.replace(/-\d{5}-of-\d{5}\.gguf$/i, '')

    for (const name of names) {
      if (!isModelFile(name) || name === base) continue
      const full = join(dir, name)
      const looksProjector = /mmproj|projector/i.test(name)
      const looksShard = new RegExp(`^${escapeRegExp(stem)}-\\d{5}-of-\\d{5}\\.gguf$`, 'i').test(name)
      const looksAdapter = /lora|adapter/i.test(name)
      if (!looksProjector && !looksShard && !looksAdapter) continue

      const info = await readGguf(full)
      if (info.error) continue

      if (looksProjector || info.role === 'projector') {
        // A projector only fits a model whose embedding width it can map into.
        const matches =
          mainInfo.embeddingLength && info.embeddingLength
            ? info.embeddingLength === mainInfo.embeddingLength
            : true
        projector.push({
          path: full, name, sizeBytes: info.sizeBytes,
          embeddingLength: info.embeddingLength ?? null,
          matches,
        })
        if (!matches) {
          problems.push(
            `视觉投影器 ${name} 的维度 (${info.embeddingLength}) 与主模型 (${mainInfo.embeddingLength}) 不一致，已排除。`,
          )
        }
      } else if (looksAdapter) {
        adapters.push({ path: full, name, sizeBytes: info.sizeBytes })
      } else if (looksShard) {
        shards.push({ path: full, name, sizeBytes: info.sizeBytes, index: info.splitIndex })
      }
    }

    // Shard completeness: a declared split must be fully present.
    const declared = mainInfo.splitCount
    if (declared && shards.length + 1 !== declared) {
      problems.push(`这是 ${declared} 分片的模型，目前只找到 ${shards.length + 1} 个文件，缺片无法启动。`)
    }

    return { projector, shards, adapters, problems }
  }

  /** Escape a literal string for use inside a RegExp. */
  const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

  /**
   * A display name a person can read.
   *
   * The filename stays the source of truth for the model's identity, but
   * `Ternary-Bonsai-2-27B-Abliterated-v2-PTQ1_0.gguf` is not what belongs in a
   * menu — drop the extension and hold the quant tag in a parenthetical.
   */
  const displayNameOf = (fileName) => {
    const stem = fileName.replace(/\.gguf$/i, '')
    // Split off a trailing quantization tag such as `-PTQ1_0`, `-Q4_K_M` or
    // `-Q8_0`; `\w` covers the internal underscores those tags use.
    const match = stem.match(/^(.*?)[-_ ]((?:IQ|Q)\d[\w]*|PTQ[\w.]+|BF16|F16|F32)$/i)
    if (!match) return stem.replace(/[-_]+/g, ' ').trim()
    const base = match[1].replace(/[-_]+/g, ' ').trim()
    return `${base}（${match[2]}）`
  }


  // ---- provider registration -----------------------------------------

  // ---- sell your own API ----------------------------------------------
  //
  // A sold endpoint is more than the LAN switch: every customer needs a key of
  // their own, so one can be revoked without rotating everyone's. llama-server
  // takes a single --api-key, so this proxy sits in front of it, owns the
  // customer keys, and forwards with the model's own key.

  let saleServer = null
  let saleTlsActive = false
  let saleTlsError = ''

  const saleKeys = (state) => {
    if (!Array.isArray(state.saleKeys)) state.saleKeys = []
    return state.saleKeys
  }

  const saleHash = (value) => createHash('sha256').update(String(value)).digest('hex')

  /** What the panel may see: never the hash, only a prefix to recognise a key. */
  const saleView = (entry) => ({
    id: entry.id,
    label: entry.label ?? '',
    prefix: entry.prefix ?? '',
    models: Array.isArray(entry.models) ? entry.models : [],
    disabled: Boolean(entry.disabled),
    createdAt: entry.createdAt ?? null,
    // null = 永久有效；否则是到期时间戳（毫秒）。
    expiresAt: entry.expiresAt ?? null,
    lastUsedAt: entry.lastUsedAt ?? null,
    requests: entry.requests ?? 0,
    promptTokens: entry.promptTokens ?? 0,
    completionTokens: entry.completionTokens ?? 0,
    // null means the key is not metered: it may call without a balance.
    credits: entry.credits ?? null,
    // Spend cap per billing period; /saleKeyReset clears it.
    quota: entry.quota ?? null,
    spent: Number(entry.spent ?? 0),
    // Spend cap per calendar day, rolled over automatically.
    dailyQuota: entry.dailyQuota ?? null,
    dailySpent: Number(entry.dailySpent ?? 0),
    dailyDay: entry.dailyDay ?? null,
    rpm: entry.rpm ?? 0,
    // 0 = unlimited; otherwise how many requests this key may hold open.
    concurrency: entry.concurrency ?? 0,
    inflight: saleInflight.get(entry.hash) ?? 0,
    inputPerM: entry.inputPerM ?? null,
    outputPerM: entry.outputPerM ?? null,
    lastCost: entry.lastCost ?? 0,
    // Empty = every model; otherwise exact names or patterns like local/*.
    models: Array.isArray(entry.models) ? entry.models : [],
  })

  /**
   * One key, one shape. The panel, the trial route and any future issuer all
   * build keys here, so a field cannot exist in one path and be missing in the
   * other — which is exactly how `dailyQuota` would have gone wrong.
   */
  const saleKeyMake = (state, fields = {}) => {
    const raw = 'sk-' + randomBytes(18).toString('base64url')
    const keys = saleKeys(state)
    const num = (value) => (value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value))
    const positive = (value) => {
      const n = num(value)
      return n != null && n > 0 ? n : null
    }
    const entry = {
      id: 'k_' + randomUUID(),
      label: typeof fields.label === 'string' && fields.label.trim() ? fields.label.trim() : '客户 ' + (keys.length + 1),
      prefix: raw.slice(0, 10),
      hash: saleHash(raw),
      models: Array.isArray(fields.models)
        ? fields.models.filter((name) => typeof name === 'string' && name.trim()).map((name) => name.trim())
        : [],
      createdAt: new Date().toISOString(),
      // Rented keys: `days` is the easy form, `expiresAt` the exact one.
      expiresAt:
        positive(fields.days) != null
          ? Date.now() + positive(fields.days) * 86400000
          : num(fields.expiresAt),
      disabled: false,
      requests: 0,
      promptTokens: 0,
      completionTokens: 0,
      // null = unmetered; a number caps what this key may spend.
      credits: num(fields.credits),
      quota: positive(fields.quota),
      spent: 0,
      dailyQuota: positive(fields.dailyQuota),
      dailySpent: 0,
      dailyDay: saleDayKey(),
      rpm: Math.floor(positive(fields.rpm) ?? 0),
      // 0 = let the customer hold as many requests open as they like.
      concurrency: Math.floor(positive(fields.concurrency) ?? 0),
      inputPerM: num(fields.inputPerM),
      outputPerM: num(fields.outputPerM),
    }
    keys.push(entry)
    return { entry, raw }
  }

  const saleKeyRotate = (state, entry) => {
    const raw = 'sk-' + randomBytes(18).toString('base64url')
    Object.assign(entry, saleRotateEntry(entry, raw, saleHash(raw), new Date().toISOString()))
    return raw
  }

  /**
   * The address a customer reached us from. X-Forwarded-For is client-written,
   * so it is only honoured when the seller states a proxy sits in front.
   */
  const saleClientIp = (req) => {
    const direct = String(req.socket?.remoteAddress ?? '').replace(/^::ffff:/, '')
    if (!cfg.saleTrustProxy) return direct
    const forwarded = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim()
    return forwarded || direct
  }

  /**
   * A seller without a reverse proxy still needs HTTPS: a bare http://
   * endpoint means the customer's key travels in clear text on every call.
   * Both files must be readable, otherwise we stay on http and say why.
   */
  const saleTlsOptions = () => {
    if (!cfg.saleTlsCert || !cfg.saleTlsKey) return null
    try {
      return { cert: readFileSync(cfg.saleTlsCert), key: readFileSync(cfg.saleTlsKey) }
    } catch (error) {
      saleTlsError = '读不到证书或私钥：' + error.message
      return null
    }
  }

  const saleAddresses = () => {
    const port = saleServer?.address()?.port ?? cfg.salePort
    const scheme = saleTlsActive ? 'https://' : 'http://'
    const urls = [scheme + '127.0.0.1:' + port + '/v1']
    for (const list of Object.values(networkInterfaces())) {
      for (const item of list ?? []) {
        if (item.family === 'IPv4' && !item.internal) urls.push(scheme + item.address + ':' + port + '/v1')
      }
    }
    return urls
  }

  /** Rough token count for a body that carries no usage block. */
  const estimateTokens = (text) => {
    const cjk = (String(text).match(/[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff]/g) ?? []).length
    return Math.max(1, cjk + Math.ceil((String(text).length - cjk) / 4))
  }

  const saleHits = new Map()
// Requests currently streaming per key. A local llama-server serves one
// request at a time, so without a per-key cap one client's batch job starves
// every other customer while their prompts sit in the queue.
const saleInflight = new Map()
// Second buckets for the panel's live view; pruned on write so it cannot grow
// with uptime. Only billed calls land here — an error is not traffic.
const saleLive = new Map()
const saleLiveAdd = (credits) => {
  const sec = Math.floor(Date.now() / 1000)
  const hit = saleLive.get(sec) ?? { calls: 0, credits: 0 }
  hit.calls += 1
  hit.credits = Number((hit.credits + Number(credits ?? 0)).toFixed(6))
  saleLive.set(sec, hit)
  if (saleLive.size > 600) {
    for (const key of saleLive.keys()) if (key < sec - 300) saleLive.delete(key)
  }
}

  /** One JSON line per served call: the invoice trail the counts cannot give. */
  const saleLedgerPath = () => join(storeDir, 'sale-ledger.jsonl')
  // Headers a browser client is allowed to read back from a cross-site call.
// Both spellings: this plugin writes x-sale-*, the separate seller gateway
// writes x-lain42-*; a shop behind either one should be readable by the same page.
const CORS_EXPOSE = 'x-sale-credits, x-sale-balance, x-lain42-credits, x-lain42-balance, x-ratelimit-limit, x-ratelimit-remaining, x-ratelimit-reset, retry-after'
const LEDGER_ROTATE_BYTES = 8 * 1024 * 1024
  const LEDGER_KEEP_FILES = 12
  const LEDGER_READ_BYTES = 8 * 1024 * 1024

  /** Rotated files first, then the live one: callers rebuild chronological order. */
  const saleLedgerFiles = () => {
    let names = []
    try {
      names = readdirSync(storeDir).filter((name) => /^sale-ledger(-\d{8}-\d{6})?\.jsonl$/.test(name))
    } catch {
      return []
    }
    const live = names.includes('sale-ledger.jsonl') ? ['sale-ledger.jsonl'] : []
    const old = names.filter((name) => name !== 'sale-ledger.jsonl').sort().reverse()
    return [...live, ...old].map((name) => join(storeDir, name))
  }

  /**
   * The ledger is append-only, so it grows forever on a busy day. Rotating at
   * 8 MiB keeps every read bounded, and the old files are kept so a month-end
   * statement still has last month in it.
   */
  const rotateLedger = () => {
    try {
      const file = saleLedgerPath()
      if (!existsSync(file) || statSync(file).size < LEDGER_ROTATE_BYTES) return
      const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')
      // 20261209-120102 → sale-ledger-20261209-120102.jsonl
      renameSync(file, join(storeDir, `sale-ledger-${stamp.slice(0, 8)}-${stamp.slice(8)}.jsonl`))
      for (const name of ledgerSegmentsToDelete(readdirSync(storeDir), LEDGER_KEEP_FILES)) unlinkSync(join(storeDir, name))
    } catch {
      /* rotation is housekeeping: never lose a call because it failed */
    }
  }

  /** Rows from the newest files, capped by bytes, in chronological order. */
  const saleLedgerRows = (maxBytes = LEDGER_READ_BYTES) => {
    const rows = []
    let budget = maxBytes
    for (const file of saleLedgerFiles()) {
      if (budget <= 0) break
      let text = ''
      try {
        text = readFileSync(file, 'utf8')
      } catch {
        continue
      }
      budget -= Buffer.byteLength(text)
      for (const line of text.split('\n')) {
        if (!line) continue
        try {
          rows.push(JSON.parse(line))
        } catch {
          /* a torn line from a killed process is skipped, not fatal */
        }
      }
    }
    return rows.sort((a, b) => String(a.at ?? '').localeCompare(String(b.at ?? '')))
  }

  const writeLedger = (line) => {
    try {
      rotateLedger()
      appendFileSync(saleLedgerPath(), JSON.stringify(line) + '\n', { mode: 0o600 })
    } catch {
      /* a full disk must not fail a paid call; the counters still hold */
    }
  }

  /** Credits per million tokens; a per-key override wins over the global price. */
  /**
   * The statement is the same text for the seller's panel and for the
   * customer's own page: one builder, so the numbers cannot disagree.
   */
  const saleStatementFor = (state, entry) => {
    const rows = saleLedgerRows().filter((row) => row.keyId === entry.id)
    const topups = (Array.isArray(state.saleTopups) ? state.saleTopups : []).filter((row) => row.keyId === entry.id)
    const money = (value) => Number(value ?? 0).toFixed(6)
    const calls = rows.length
    const tokens = rows.reduce((sum, row) => sum + Number(row.promptTokens ?? 0) + Number(row.completionTokens ?? 0), 0)
    const spent = Number(rows.reduce((sum, row) => sum + Number(row.credits ?? 0), 0).toFixed(6))
    const topped = Number(topups.reduce((sum, row) => sum + Number(row.credits ?? 0), 0).toFixed(6))
    const first = rows.length ? String(rows[0].at ?? '') : ''
    const last = rows.length ? String(rows[rows.length - 1].at ?? '') : ''
    const stamp = (iso) => String(iso ?? '').slice(0, 19).replace('T', ' ')
    const statement = [
      `# 对账单 · ${entry.label || entry.id}`,
      '',
      `密钥：${entry.prefix}…（${entry.disabled ? '已停用' : '正常'}）`,
      `当前余额：${entry.credits == null ? '不计量' : money(entry.credits) + ' 积分'}`,
      `累计充值：${money(topped)} 积分（${topups.length} 笔）`,
      `累计消耗：${money(spent)} 积分（${calls} 次调用，${tokens} tokens）`,
      first ? `首次调用：${stamp(first)}` : '首次调用：—',
      last ? `最近调用：${stamp(last)}` : '最近调用：—',
      entry.quota == null ? '周期额度：不限' : `周期额度：${money(entry.spent)} / ${money(entry.quota)} 积分`,
      entry.dailyQuota == null ? '日额度：不限' : `日额度：${money(entry.dailySpent)} / ${money(entry.dailyQuota)} 积分（${entry.dailyDay ?? ''}）`,
      entry.expiresAt ? `有效期：${new Date(entry.expiresAt).toISOString().slice(0, 10)}${saleExpired(entry) ? '（已过期）' : `（剩 ${saleDaysLeft(entry)} 天）`}` : '有效期：永久',
      '',
      '## 收款记录',
      ...(topups.length
        ? topups.slice(-20).map((row) => `- ${stamp(row.at)} ${Number(row.credits) > 0 ? '+' : ''}${money(row.credits)}${row.note ? ' · ' + row.note : ''} → 余 ${money(row.balance)}`)
        : ['- 无']),
      '',
      '## 最近调用',
      ...(rows.length
        ? rows.slice(-10).reverse().map((row) => `- ${stamp(row.at)} ${row.model || ''} ${Number(row.promptTokens ?? 0)}→${Number(row.completionTokens ?? 0)} tokens 扣 ${money(row.credits)}${row.aborted ? ' · 中途挂断' : ''}`)
        : ['- 无']),
    ].join('\n')
    return { statement, calls, tokens, spent, topped }
  }

  /** A key may carry its own price; the global one is only the fallback. */
  const saleKeyPrice = (entry, state) => {
    const base = salePrice(state)
    return {
      input: Number(entry.inputPerM ?? base.input),
      output: Number(entry.outputPerM ?? base.output),
    }
  }

  const salePrice = (state) => ({
    input: Number(state.salePricing?.input ?? 1.5),
    output: Number(state.salePricing?.output ?? 6),
  })

  /**
   * Book one served call: counters always, credits only on a metered key.
   * Returns the numbers the response headers report.
   */
  const saleCharge = (digest, promptTokens, completionTokens, meta = {}) => {
    try {
      const state = load()
      const entry = saleKeys(state).find((k) => k.hash === digest)
      if (!entry) return { credits: 0, balance: null }
      const price = salePrice(state)
      const inputPerM = Number(entry.inputPerM ?? price.input)
      const outputPerM = Number(entry.outputPerM ?? price.output)
      const cost = saleCost(promptTokens, completionTokens, inputPerM, outputPerM)
      entry.requests = (entry.requests ?? 0) + 1
      entry.promptTokens = (entry.promptTokens ?? 0) + promptTokens
      entry.completionTokens = (entry.completionTokens ?? 0) + completionTokens
      entry.lastCost = cost
      entry.spent = Number((Number(entry.spent ?? 0) + cost).toFixed(6))
      const day = saleDayKey()
      if (entry.dailyDay !== day) {
        entry.dailyDay = day
        entry.dailySpent = 0
      }
      entry.dailySpent = Number((Number(entry.dailySpent ?? 0) + cost).toFixed(6))
      entry.lastUsedAt = new Date().toISOString()
      if (entry.credits != null) entry.credits = Number((Number(entry.credits) - cost).toFixed(6))
      writeLedger({
        at: entry.lastUsedAt,
        keyId: entry.id,
        label: entry.label ?? '',
        prefix: entry.prefix ?? '',
        model: meta.model ?? '',
        promptTokens,
        completionTokens,
        credits: cost,
        balance: entry.credits ?? null,
        stream: Boolean(meta.stream),
        // True when the customer hung up mid-stream: they were billed for the
        // tokens that actually reached them, not for the whole answer.
        aborted: Boolean(meta.aborted),
      })
      // Never throttle a charge: a skipped write would silently refund the call
      // and leave the counters one behind the ledger.
      save(state)
      saleLiveAdd(cost)
      return { credits: cost, balance: entry.credits ?? null }
    } catch {
      /* counters are best-effort; a failed write must not break the call */
      return { credits: 0, balance: null }
    }
  }

  /**
   * `soft` skips the rate limit and the balance check: asking your own balance
   * must work even when the key is broke or throttled.
   */
  const saleAuthorize = (req, soft = false) => {
    const raw = String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '').trim()
    if (!raw) return { error: { status: 401, code: 'missing_key', message: '缺少 Authorization: Bearer <key>' } }
    const state = load()
    const digest = saleHash(raw)
    const entry = saleKeys(state).find(
      (key) =>
        !key.disabled &&
        typeof key.hash === 'string' &&
        key.hash.length === digest.length &&
        timingSafeEqual(Buffer.from(key.hash), Buffer.from(digest)),
    )
    if (!entry) return { error: { status: 401, code: 'invalid_key', message: '密钥无效或已停用' } }

    // The deadline is checked before the rpm window, the daily counter and the
    // balance: an expired key must not consume a slot, reset a counter or
    // touch money. Soft calls (me/catalog/statement) still pass so the
    // customer can read their own bill and ask for a renewal.
    if (!soft && saleExpired(entry)) {
      const at = new Date(Number(entry.expiresAt)).toISOString().slice(0, 10)
      return {
        error: {
          status: 403,
          code: 'key_expired',
          message: '密钥已到期（' + at + '），请联系卖家续期',
        },
      }
    }

    // Rate limit first: a flood costs nothing to reject and must not reach the
    // balance check, or a broken client would drain a funded key by retrying.
    const rpm = Number(entry.rpm ?? 0)
    let rate = null
    if (rpm > 0) {
      const now = Date.now()
      const hits = (saleHits.get(digest) ?? []).filter((at) => now - at < 60000)
      // The window is a list of timestamps, so the reset is when the oldest
      // one expires — not a fixed 60 s from now, which would move every call.
      const resetMs = hits.length ? Math.max(0, hits[0] + 60000 - now) : 60000
      if (!soft) {
        if (hits.length >= rpm) {
          return {
            error: {
              status: 429,
              code: 'rate_limited',
              message: '超过每分钟 ' + rpm + ' 次限制',
              retryAfter: Math.max(1, Math.ceil(resetMs / 1000)),
            },
            rate: { limit: rpm, remaining: 0, resetMs },
          }
        }
        hits.push(now)
        saleHits.set(digest, hits)
      }
      rate = { limit: rpm, remaining: Math.max(0, rpm - hits.length), resetMs }
    }

    // In-flight cap: a second batch job on the same key is rejected here so
    // the first one is not slowed down for everyone behind it. Counted after
    // the rpm window, which is the cheaper rejection.
    const concurrency = Number(entry.concurrency ?? 0)
    if (!soft && saleConcurrencyBlocked(saleInflight.get(digest) ?? 0, concurrency)) {
      return {
        error: {
          status: 429,
          code: 'too_many_inflight',
          message: '这个密钥已有 ' + concurrency + ' 个请求在处理中，请等其中一个结束再发',
          retryAfter: 5,
        },
        rate: { limit: rpm, remaining: 0, resetMs: 5000 },
      }
    }

    // A new local day resets the daily counter before anything reads it, and
    // the rollover is persisted even for a soft call so /v1/me never shows a
    // yesterday total.
    const day = saleDayKey()
    if (entry.dailyQuota != null && entry.dailyDay !== day) {
      entry.dailyDay = day
      entry.dailySpent = 0
      save(state)
    }

    if (!soft && saleDailyReached(entry, day)) {
      return { error: { status: 403, code: 'daily_quota_exhausted', message: '今日额度已用完（' + Number(entry.dailySpent ?? 0).toFixed(6) + ' / ' + Number(entry.dailyQuota).toFixed(6) + ' 积分），明日自动恢复' } }
    }

    if (!soft && saleQuotaReached(entry)) {
      return { error: { status: 403, code: 'quota_exhausted', message: '本周期额度已用完（' + Number(entry.spent ?? 0).toFixed(6) + ' / ' + Number(entry.quota).toFixed(6) + ' 积分）' } }
    }

    if (!soft && entry.credits != null && Number(entry.credits) <= 0) {
      return { error: { status: 402, code: 'insufficient_credits', message: saleBrokeHint(entry.credits, topupNoteOf(state)) } }
    }
    return { entry, state, digest, rate }
  }

  /** Seller-written top-up instructions; the state value wins over the config. */
  const topupNoteOf = (state) => {
    const saved = typeof state?.saleTopupNote === 'string' ? state.saleTopupNote : ''
    return (saved || cfg.saleTopupNote || '').trim()
  }

  const saleAllowed = (entry, model) => {
    const allow = Array.isArray(entry.models) ? entry.models.filter(Boolean) : []
    if (!allow.length) return true
    const names = [model.id, model.name, 'local/' + model.id, 'local/' + model.name]
    return saleModelMatch(allow, names)
  }

  const saleAutoStartOn = (state) => Boolean(state.saleAutoStart ?? cfg.saleAutoStart)

  // Two customers asking for the same cold model should wait for one load, not
  // race two llama-server processes onto the same port.
  // model id (or 'local/<id>' as the request names it) -> last settled call at.
  const saleLastUse = new Map()
  const saleStarts = new Map()
  const saleStartModel = (state, model) => {
    const pending = saleStarts.get(model.id)
    if (pending) return pending
    const task = start(state, model.id).finally(() => saleStarts.delete(model.id))
    saleStarts.set(model.id, task)
    return task
  }

  const saleNoModel = (wanted) => ({
    error: {
      status: 503,
      code: 'no_model_running',
      message: wanted
        ? '模型 ' + wanted + ' 还没启动；等卖家启动，或开启「按需启动」'
        : '名下的模型都还没启动',
    },
  })

  /** Resolving may load a model, so this is async: the answer waits for it. */
  const salePick = async (state, entry, wanted) => {
    pruneRunning()
    const live = state.models.filter((m) => running.has(m.id))
    const named = (m) => [m.id, m.name, 'local/' + m.id, 'local/' + m.name].includes(wanted)
    if (!wanted) {
      const allowed = live.filter((m) => saleAllowed(entry, m))
      if (!allowed.length) return saleNoModel('')
      return { model: allowed[0] }
    }
    const hot = live.find(named)
    if (hot) {
      if (!saleAllowed(entry, hot)) return { error: { status: 403, code: 'model_not_allowed', message: '这个密钥不能调用 ' + wanted } }
      return { model: hot }
    }
    const cold = state.models.find(named)
    if (!cold) return { error: { status: 404, code: 'model_not_found', message: '没有这个模型 ' + wanted } }
    if (!saleAllowed(entry, cold)) return { error: { status: 403, code: 'model_not_allowed', message: '这个密钥不能调用 ' + wanted } }
    if (!saleAutoStartOn(state)) return saleNoModel(wanted)
    // Loading one model displaces whichever is running: fine for one seller
    // clicking buttons, wrong to do under a live customer's stream.
    if (running.size) {
      // One card, several models on sale. Displacing an incumbent is only fair
      // when nobody has touched it for a while; a live customer's stream must
      // never be cut off because someone else asked for a different model.
      const swapLimit = Number(state.saleSwapIdleMs ?? cfg.saleSwapIdleMs ?? 0)
      const idleOf = (model) => saleIdleMs(saleLastUse.get(model.id) ?? saleLastUse.get('local/' + model.id), model.runtime?.startedAt)
      const idles = live.map(idleOf)
      if (swapLimit > 0 && idles.length && idles.every((idle) => saleSwapAllowed(idle, swapLimit))) {
        for (const one of live) await stop(state, one.id)
        pruneRunning()
      } else {
        const coldest = Math.min(...idles)
        return {
          error: {
            status: 503,
            code: 'gpu_busy',
            message: swapLimit > 0
              ? '已有模型在用显卡（最近 ' + Math.round(coldest / 1000) + ' 秒内有调用），无法让位给 ' + wanted + '；空闲满 ' + Math.round(swapLimit / 1000) + ' 秒后会自动切换'
              : '已有模型在用显卡，无法按需启动 ' + wanted + '；等它空闲或由卖家切换',
          },
        }
      }
    }
    const started = await saleStartModel(state, cold)
    if (!started.ok) {
      return { error: { status: 503, code: 'model_start_failed', message: '按需启动失败：' + (started.error ?? '未知原因') } }
    }
    return { model: state.models.find((m) => m.id === cold.id) ?? cold }
  }

  /** Rate-limit state as headers: a client can back off without guessing. */
  const saleRateHeaders = (res, rate) => {
    if (!rate) return
    res.setHeader('x-ratelimit-limit', String(rate.limit))
    res.setHeader('x-ratelimit-remaining', String(rate.remaining))
    res.setHeader('x-ratelimit-reset', String(Math.max(0, Math.ceil(rate.resetMs / 1000))))
  }

  const saleSend = (res, status, payload) => {
    const body = JSON.stringify(payload)
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(body) })
    res.end(body)
  }

  // Bounded on purpose: a scanner hammering 401s must not grow this list forever.
  const saleFailures = []
  const saleNoteFailure = (code, path) => {
    saleFailures.push({ at: Date.now(), code: String(code || 'unknown'), path: String(path || '') })
    if (saleFailures.length > 300) saleFailures.splice(0, saleFailures.length - 300)
  }

  const saleError = (res, failure) => {
    saleNoteFailure(failure.code, res?.__salePath)
    if (failure.retryAfter) res.setHeader('retry-after', String(failure.retryAfter))
    saleSend(res, failure.status, { error: { type: 'invalid_request_error', code: failure.code, message: failure.message } })
  }

  /** Count what a finished response cost, from its usage block or by estimate. */
  const saleSettle = (digest, requestBody, captured, stream = false, extra = {}) => {
    let model = ''
    try {
      model = String(JSON.parse(requestBody)?.model ?? '')
    } catch {
      /* a body that is not JSON still gets billed by estimate */
    }
    let promptTokens = 0
    let completionTokens = 0
    const usage = [...String(captured).matchAll(/"usage"\s*:\s*(\{[^{}]*\})/g)].pop()
    if (usage) {
      try {
        const parsed = JSON.parse(usage[1])
        promptTokens = Number(parsed.prompt_tokens ?? parsed.input_tokens ?? 0) || 0
        completionTokens = Number(parsed.completion_tokens ?? parsed.output_tokens ?? 0) || 0
      } catch {
        /* a malformed usage block falls through to the estimate */
      }
    }
    if (!promptTokens && !completionTokens) {
      promptTokens = estimateTokens(requestBody)
      completionTokens = estimateTokens(captured)
    }
    // When was this model last asked for anything? The idle swap reads this and
    // the panel shows it; it is memory-only because a restart resets idleness.
    if (model) saleLastUse.set(String(model), Date.now())
    return saleCharge(digest, promptTokens, completionTokens, { model, stream, aborted: Boolean(extra.aborted) })
  }

  const saleForward = (req, res, url, auth, requestBody, target) => {
    const headers = { 'content-type': 'application/json', accept: String(req.headers.accept ?? 'application/json') }
    // The customer's key stops here: llama-server only ever sees its own.
    if (target.apiKey) headers.authorization = 'Bearer ' + target.apiKey
    const upstream = httpRequest(
      { host: '127.0.0.1', port: target.port, path: url.pathname + url.search, method: 'POST', headers },
      (up) => {
        const type = String(up.headers['content-type'] ?? 'application/json')
        const streaming = /text\/event-stream/i.test(type)

        // A stream cannot carry the price in a header: it is written before the
        // last token exists. Pass it straight through and settle at the end.
        if (streaming) {
          res.writeHead(up.statusCode ?? 502, { 'content-type': type, 'cache-control': 'no-cache' })
          // A reverse proxy drops an idle socket long before a 13B model on a
          // laptop finishes its prompt. A comment frame is legal SSE, ignored by
          // every client, and keeps the pipe alive until the first token.
          const beatMs = Number(cfg.saleHeartbeatMs ?? 15000)
          let beat = null
          const stopBeat = () => {
            if (beat) clearInterval(beat)
            beat = null
          }
          if (beatMs > 0) {
            beat = setInterval(() => {
              if (!res.writableEnded && !res.destroyed) res.write(': keep-alive\n\n')
            }, beatMs)
            if (typeof beat.unref === 'function') beat.unref()
          }
          let captured = ''
          let settled = false
          let aborted = false
          const settleOnce = () => {
            if (settled) return
            settled = true
            stopBeat()
            if ((up.statusCode ?? 500) < 400) saleSettle(auth.digest, requestBody, captured, true, { aborted })
          }
          // A customer who hangs up does not stop the model by itself: without
          // this the GPU keeps generating and the key is charged for an answer
          // nobody received. Abort upstream and bill only what was delivered.
          const hangUp = () => {
            if (res.writableEnded) return
            aborted = true
            up.destroy()
            settleOnce()
          }
          res.on('close', hangUp)
          req.on('aborted', hangUp)
          if (res.destroyed) hangUp()
          up.on('data', (chunk) => {
            if (captured.length < 512 * 1024) captured += chunk.toString('utf8')
            if (!res.writableEnded) res.write(chunk)
          })
          up.on('end', () => {
            if (!res.writableEnded) res.end()
            settleOnce()
          })
          up.on('error', () => {
            if (!res.writableEnded) res.end()
            settleOnce()
          })
          return
        }

        // Buffered, so the response can state what it cost and the balance left.
        const chunks = []
        let size = 0
        let gone = false
        // Both signals matter: 'close' covers a socket that went away, while
        // 'aborted' catches a request torn down mid-flight.
        const drop = () => {
          if (res.writableEnded) return
          gone = true
          up.destroy()
        }
        res.on('close', drop)
        req.on('aborted', drop)
        // A hangup can arrive before this point (a slow body read is enough) and
        // a missed event never fires again, so look at the response socket too.
        // Only `res`: an incoming request marks itself destroyed once its body is
        // consumed, and treating that as a hangup would drop every normal call.
        if (res.destroyed) drop()
        up.on('data', (chunk) => {
          size += chunk.length
          if (size <= 16 * 1024 * 1024) chunks.push(chunk)
        })
        up.on('end', () => {
          // Nobody is listening any more: the answer was never delivered, so it
          // is not billed. Settling would charge for a body that was dropped.
          if (gone) return
          const body = Buffer.concat(chunks)
          // llama-server rejecting the plugin's own key is a seller-side
          // misconfiguration; passing the 401 through blames the customer.
          if (up.statusCode === 401) {
            return saleSend(res, 502, {
              error: {
                type: 'api_error',
                code: 'upstream_auth',
                message: '本机 llama-server 拒绝了插件持有的密钥（卖家侧配置问题），不是你的密钥问题',
              },
            })
          }
          // A rejected call was not a served one: only 2xx counts as usage.
          const billed = (up.statusCode ?? 500) < 400
            ? saleSettle(auth.digest, requestBody, body.toString('utf8'))
            : { credits: 0, balance: null }
          const out = { 'content-type': type, 'cache-control': 'no-cache', 'x-sale-credits': String(billed.credits ?? 0) }
          if (billed?.balance != null) out['x-sale-balance'] = String(billed.balance)
          res.writeHead(up.statusCode ?? 502, out)
          res.end(body)
        })
        up.on('error', () => {
          if (gone || res.writableEnded) return
          if (!res.headersSent) saleSend(res, 502, { error: { type: 'api_error', code: 'upstream_failed', message: '转发中断' } })
          else res.end()
        })
      },
    )
    // A wedged model would otherwise hold the customer's socket open forever.
    const timeoutMs = Number(cfg.saleTimeoutMs ?? 300000)
    upstream.setTimeout(timeoutMs, () => {
      if (!res.writableEnded && !res.headersSent) {
        saleSend(res, 504, { error: { type: 'api_error', code: 'upstream_timeout', message: '上游 ' + timeoutMs + 'ms 内没有响应' } })
      }
      upstream.destroy()
    })
    upstream.on('error', (error) => {
      if (res.writableEnded) return
      if (!res.headersSent) saleSend(res, 502, { error: { type: 'api_error', code: 'upstream_failed', message: '转发失败：' + error.message } })
      else res.end()
    })
    upstream.end(requestBody)
  }

  // A shop on a public port must not answer '*' to every website: that hands
  // any page on the internet the ability to spend a key that leaks. The
  // seller names the sites they trust, and nothing else is allowed.
  const saleCorsOriginOf = () => load().saleCors ?? cfg.saleCors ?? ''
  const saleCorsHeaders = (req, res) => {
    const origin = String(req.headers?.origin ?? '')
    if (!origin) return ''
    const allowed = saleCorsOrigin(saleCorsOriginOf(), origin)
    if (!allowed) return ''
    res.setHeader('access-control-allow-origin', allowed)
    res.setHeader('vary', 'origin')
    // Without this a browser cannot read the price of a call it just made.
    res.setHeader('access-control-expose-headers', CORS_EXPOSE)
    return allowed
  }

  /**
   * Sell-side self-check: one real call through the public door, billed and
   * ledgered, then everything rolled back. Sellers ask "是不是我这边坏了" and
   * the only honest answer is a request that actually travels the path.
   */
  const saleSmoke = async (args = {}) => {
    const steps = []
    const add = (name, ok, detail = '') => {
      steps.push({ name, ok: Boolean(ok), detail: String(detail == null ? '' : detail) })
      return Boolean(ok)
    }
    if (!add('售卖端口', Boolean(saleServer), saleServer ? '端口 ' + (saleServer.address()?.port ?? cfg.salePort) : '还没开启售卖')) {
      return { ok: false, steps }
    }
    const before = load()
    const wanted = typeof args.id === 'string' ? before.models.find((one) => one.id === args.id) : null
    const model = wanted ?? before.models.find((one) => running.has(one.id)) ?? null
    if (!add('模型在跑', Boolean(model && running.has(model.id)), model ? (running.has(model.id) ? model.name : model.name + ' 还没启动') : '没有登记任何模型')) {
      return { ok: false, steps }
    }
    const made = saleKeyMake(before, { label: '自检（可删）', credits: 1, rpm: 0, models: ['local/' + model.id] })
    save(before)
    const cleanup = () => {
      try {
        const fresh = load()
        fresh.saleKeys = saleKeys(fresh).filter((one) => one.id !== made.entry.id)
        save(fresh)
      } catch {
        /* a failed cleanup leaves a 1-credit key; the panel shows it */
      }
    }
    add('发一把临时密钥', true, made.entry.prefix + '…（余额 1 积分，用完即删）')
    const port = saleServer.address()?.port ?? cfg.salePort
    const url = (saleTlsActive ? 'https://' : 'http://') + '127.0.0.1:' + port + '/v1/chat/completions'
    const started = Date.now()
    let beats = 0
    let firstChunkAt = 0
    let status = 0
    let text = ''
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), Number(cfg.saleTimeoutMs ?? 300000))
      const reply = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: { authorization: 'Bearer ' + made.raw, 'content-type': 'application/json' },
        body: JSON.stringify({ model: 'local/' + model.id, messages: [{ role: 'user', content: '自检：请回复 ok' }], max_tokens: 16, stream: true }),
      })
      status = reply.status
      if (reply.body) {
        const reader = reply.body.getReader()
        const decoder = new TextDecoder()
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          const piece = decoder.decode(value, { stream: true })
          if (!firstChunkAt) firstChunkAt = Date.now() - started
          if (piece.includes(': keep-alive')) beats += piece.split(': keep-alive').length - 1
          text += piece
        }
      }
      clearTimeout(timer)
    } catch (err) {
      add('真实调用', false, err?.message ?? String(err))
      cleanup()
      return { ok: false, steps }
    }
    const elapsed = Date.now() - started
    add('真实调用', status === 200, 'HTTP ' + status + ' · ' + elapsed + ' ms · 首字节 ' + (firstChunkAt || elapsed) + ' ms · 心跳 ' + beats + ' 次')
    add('流式内容', text.includes('data:'), text.includes('data:') ? '收到 SSE 数据帧' : '响应里没有 data: 帧')
    // Reload: billing happened in the server, not in this closure.
    const after = load()
    const billed = saleKeys(after).find((one) => one.id === made.entry.id)
    const spent = billed ? Number((1 - Number(billed.credits ?? 1)).toFixed(6)) : 0
    add('计费', Boolean(billed && billed.requests > 0 && spent > 0), billed ? '调用 ' + billed.requests + ' 次 · 扣 ' + spent + ' 积分 · 余 ' + Number(billed.credits ?? 0).toFixed(6) : '找不到刚发的密钥')
    const row = saleLedgerRows(64 * 1024).filter((one) => one.keyId === made.entry.id).pop()
    add('流水', Boolean(row), row ? row.promptTokens + '→' + row.completionTokens + ' tokens · ' + row.model : '台账里没有这次调用')
    cleanup()
    return { ok: steps.every((one) => one.ok), steps, credits: spent, model: 'local/' + model.id, url }
  }
  const saleHandler = (req, res) => {
    saleCorsHeaders(req, res)
    if (req.method === 'OPTIONS') {
      const origin = String(req.headers?.origin ?? '')
      if (!origin) {
        res.writeHead(204)
        res.end()
        return
      }
      const allowed = saleCorsOrigin(saleCorsOriginOf(), origin)
      if (!allowed) {
        return saleError(res, { status: 403, code: 'cors_origin', message: '来源不在卖家的允许清单里：' + origin })
      }
      res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS')
      res.setHeader('access-control-allow-headers', 'authorization, content-type')
      res.setHeader('access-control-max-age', '600')
      res.writeHead(204)
      res.end()
      return
    }
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    // Failures are counted per route so the panel can say where a customer stopped.
    res.__salePath = url.pathname
    if (req.method === 'GET' && (url.pathname === '/account' || url.pathname === '/v1/account')) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' })
      res.end(saleAccountPage(load()))
      return
    }
    // A buyer who just got a key should be able to see the thing answer,
    // without writing any code first.
    if (req.method === 'GET' && (url.pathname === '/try' || url.pathname === '/try/')) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' })
      res.end(saleTryPage(load()))
      return
    }
    // Liveness for reverse proxies and customers: no key, no secrets — just
    // whether the proxy is up and whether anything is actually servable.
    if (req.method === 'GET' && (url.pathname === '/health' || url.pathname === '/v1/health')) {
      const state = load()
      const live = state.models.filter((m) => running.has(m.id))
      saleSend(res, 200, {
        ok: true,
        service: 'dsh-local-models-sale',
        status: live.length ? 'ok' : 'degraded',
        models: { total: state.models.length, ready: live.length },
        inflight: [...saleInflight.values()].reduce((sum, n) => sum + n, 0),
        uptime_seconds: Math.floor(process.uptime()),
      })
      return
    }

    // A browser pointed at the sale port should see the offer, not a 404.
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      const page = saleLanding(load())
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' })
      res.end(page)
      return
    }
    // Buying and trials live before any authorisation: the caller has no key
    // yet, which is the whole point of these routes.
    if (req.method === 'GET' && (url.pathname === '/buy' || url.pathname === '/buy/')) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' })
      res.end(saleBuyPage(load()))
      return
    }
    if (url.pathname === '/v1/buy') {
      if (req.method !== 'POST') {
        return saleError(res, { status: 405, code: 'method_not_allowed', message: 'POST {"email":"…","credits":10}' })
      }
      void saleBuyRoute(req, res)
      return
    }
    if (url.pathname === '/v1/trial' || url.pathname === '/trial') {
      void saleTrialRoute(req, res)
      return
    }
    const meRoute = req.method === 'GET' && (url.pathname === '/v1/me' || url.pathname === '/me')
    // Reading the catalog is not a call: it must not eat the customer's
    // minute, or a client that lists models before each request throttles
    // itself out of business.
    const catalogRoute = req.method === 'GET' && (url.pathname === '/v1/models' || url.pathname === '/models' || url.pathname.startsWith('/v1/models/'))
    // Same as /v1/me: a customer who cannot pay still has to be able to read
    // the bill that explains why.
    const statementRoute = req.method === 'GET' && (url.pathname === '/v1/statement' || url.pathname === '/statement')
    // Rotating must work while broke: a customer who cannot call still needs a
    // new key, and the request carries the old one anyway.
    const rotateRoute = req.method === 'POST' && (url.pathname === '/v1/rotate' || url.pathname === '/rotate')
    const auth = saleAuthorize(req, meRoute || catalogRoute || statementRoute || rotateRoute)
    saleRateHeaders(res, auth.rate)
    if (auth.error) return saleError(res, auth.error)

    // A machine with one GPU cannot serve an unbounded queue: past the ceiling
    // every request waits for a slot it will never get and the customer sees a
    // 504 timeout instead of an honest 503.
    if (!meRoute && !catalogRoute && !statementRoute && !rotateRoute) {
      const live = [...saleInflight.values()].reduce((sum, n) => sum + n, 0)
      // Read from the store, not the config: the seller changes it from the
      // panel, and a restart to apply a number would drop every open socket.
      const ceiling = Number(load().saleMaxInflight ?? cfg.saleMaxInflight ?? 0)
      if (saleQueueFull(live, ceiling)) {
        return saleError(res, { status: 503, code: 'queue_full', retryAfter: 3, message: '本店同时在途请求已达 ' + ceiling + ' 个，约 3 秒后重试' })
      }
    }
    // Hold one slot for the whole life of the response. 'close' fires for a
    // finished body and for a hung-up client alike, so the slot cannot leak —
    // unlike a decrement in the settle path, which an abort could skip.
    if (!meRoute && !catalogRoute && !statementRoute && !rotateRoute) {
      const digest = auth.digest
      saleInflight.set(digest, (saleInflight.get(digest) ?? 0) + 1)
      res.on('close', () => {
        const left = (saleInflight.get(digest) ?? 1) - 1
        if (left > 0) saleInflight.set(digest, left)
        else saleInflight.delete(digest)
      })
    }

    if (meRoute) {
      const view = saleView(auth.entry)
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-cache' })
      res.end(JSON.stringify({
        object: 'account',
        key: view.prefix + '…',
        label: view.label,
        credits: view.credits,
        rpm: view.rpm,
        concurrency: view.concurrency,
        inflight: view.inflight,
        queue_max: Number(load().saleMaxInflight ?? cfg.saleMaxInflight ?? 0),
        queue_live: [...saleInflight.values()].reduce((sum, n) => sum + n, 0),
        requests: view.requests,
        prompt_tokens: view.promptTokens,
        completion_tokens: view.completionTokens,
        last_cost: view.lastCost,
        // Caps are reported next to the counters they measure, so a client can
        // tell "out of balance" from "out of today's quota" without docs.
        quota: view.quota,
        spent: view.spent,
        daily_quota: view.dailyQuota,
        daily_spent: view.dailySpent,
        daily_day: view.dailyDay,
        models: view.models,
        // The key's own price first: a client showing cost must show what
        // this key is actually charged, not the shop default.
        pricing: saleKeyPrice(auth.entry, auth.state),
        pricing_default: salePrice(auth.state),
        // Where to send money, straight from the seller's own note.
        topup_note: topupNoteOf(auth.state),
        // null = never expires; days_left is what a customer actually asks.
        expires_at: view.expiresAt ? new Date(view.expiresAt).toISOString() : null,
        days_left: saleDaysLeft(auth.entry),
      }))
      return
    }

    // A leaked key is the customer's emergency, not the seller's. Rotating in
    // place keeps the balance and the ledger: only the secret changes.
    if (rotateRoute) {
      const raw = saleKeyRotate(auth.state, auth.entry)
      save(auth.state)
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
      res.end(JSON.stringify({
        ok: true,
        key: raw,
        prefix: raw.slice(0, 10),
        hint: '旧密钥立即失效，余额与累计用量都不变。新密钥只显示这一次。',
      }))
      return
    }
    if (req.method === 'GET' && (url.pathname === '/v1/statement' || url.pathname === '/statement')) {
      const built = saleStatementFor(auth.state, auth.entry)
      res.writeHead(200, { 'content-type': 'text/markdown; charset=utf-8', 'cache-control': 'no-cache' })
      res.end(built.statement)
      return
    }

    const price = saleKeyPrice(auth.entry, auth.state)
    const saleEntry = (m) => ({
      id: 'local/' + m.id,
      object: 'model',
      created: 0,
      owned_by: 'local-models',
      // A stopped model is still on offer; the customer just cannot call it yet.
      ready: running.has(m.id),
      name: m.name,
      // Credits per million tokens, as billed to this key.
      input_credits_per_m: price.input,
      output_credits_per_m: price.output,
    })

    if (req.method === 'GET' && (url.pathname === '/v1/models' || url.pathname === '/models')) {
      const offered = auth.state.models.filter((m) => saleAllowed(auth.entry, m))
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ object: 'list', data: offered.map(saleEntry) }))
      return
    }

    const oneModel = req.method === 'GET' ? /^\/v1\/models\/(.+)$/.exec(url.pathname) : null
    if (oneModel) {
      const wanted = decodeURIComponent(oneModel[1])
      const match = auth.state.models.find((m) => [m.id, m.name, 'local/' + m.id, 'local/' + m.name].includes(wanted))
      if (!match) return saleError(res, { status: 404, code: 'model_not_found', message: '没有这个模型 ' + wanted })
      if (!saleAllowed(auth.entry, match)) return saleError(res, { status: 403, code: 'model_not_allowed', message: '这个密钥不能调用 ' + wanted })
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(saleEntry(match)))
      return
    }

    if (req.method !== 'POST' || !saleRouteOf(url.pathname)) {
      return saleError(res, { status: 404, code: 'unknown_route', message: '不支持的路径 ' + url.pathname })
    }

    const chunks = []
    let size = 0
    let stopped = false
    req.on('data', (chunk) => {
      if (stopped) return
      size += chunk.length
      // Matches what a reverse proxy is told to allow; a smaller cap here would
      // reject requests the proxy happily accepted.
      if (size > Number(cfg.saleMaxBodyMb ?? 32) * 1024 * 1024) {
        stopped = true
        saleError(res, { status: 413, code: 'too_large', message: '请求体超过 ' + Number(cfg.saleMaxBodyMb ?? 32) + ' MB' })
        return
      }
      chunks.push(chunk)
    })
    req.on('end', async () => {
      if (stopped) return
      const requestBody = Buffer.concat(chunks).toString('utf8')
      let payload = {}
      try {
        payload = requestBody ? JSON.parse(requestBody) : {}
      } catch {
        return saleError(res, { status: 400, code: 'bad_json', message: '请求体不是 JSON' })
      }
      const picked = await salePick(auth.state, auth.entry, typeof payload.model === 'string' ? payload.model : '')
      if (picked.error) return saleError(res, picked.error)
      saleForward(req, res, url, auth, requestBody, picked.model)
    })
  }

  const ensureSaleServer = () =>
    new Promise((resolve) => {
      if (saleServer) return resolve({ ok: true, port: saleServer.address()?.port ?? cfg.salePort })
      const tls = saleTlsOptions()
      const server = tls ? createTlsServer(tls, saleHandler) : createServer(saleHandler)
      server.on('error', (error) => resolve({ ok: false, error: '端口 ' + cfg.salePort + ' 无法监听：' + error.message }))
      server.listen(cfg.salePort, '0.0.0.0', () => {
        saleServer = server
        saleTlsActive = Boolean(tls)
        resolve({ ok: true, port: cfg.salePort, tls: saleTlsActive, tlsError: saleTlsError || undefined })
      })
    })

  const closeSaleServer = () => {
    if (!saleServer) return
    const server = saleServer
    saleServer = null
    try {
      server.close()
    } catch {
      /* already gone */
    }
  }

  /**
   * Public trial endpoint. GET describes the offer, POST hands out one key.
   * Abuse control is two-sided: one key per email ever, one per address per
   * window — an email alone is free to invent, an address is not.
   */
  /**
   * A page at the root of the sale port, so a customer who pastes the address
   * into a browser gets the price list and the trial command instead of a 404.
   */
  const saleLanding = (state) => {
    const esc = (value) => String(value ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch])
    const trial = trialCfg(state)
    const buy = buyCfg(state)
    const price = salePrice(state)
    const base = (state.salePublicUrl || cfg.salePublicUrl || saleAddresses()[0] || '').replace(/\/v1$/, '')
    const rows = state.models
      .map((m) => `<tr><td><code>local/${esc(m.id)}</code></td><td>${esc(m.name)}</td><td>${running.has(m.id) ? '在跑' : '已停止'}</td><td>${esc(price.input)} / ${esc(price.output)}</td></tr>`)
      .join('')
    return [
      '<!doctype html><meta charset="utf-8"><title>Lain42 本地模型 API</title>',
      '<style>body{font:15px/1.6 system-ui,sans-serif;max-width:760px;margin:40px auto;padding:0 20px;color:#111}',
      'code,pre{background:#f4f4f5;border-radius:6px}pre{padding:12px;overflow:auto}table{border-collapse:collapse;width:100%}',
      'td,th{border-bottom:1px solid #e4e4e7;padding:6px 8px;text-align:left}</style>',
      '<h1>本地模型 API</h1>',
      `<p>OpenAI 兼容接口，按积分计费（1 元 = 10 积分）。输入 ${esc(price.input)} / 输出 ${esc(price.output)} 积分每百万 token。</p>`,
      `<p>Base URL：<code>${esc(base)}/v1</code></p>`,
      '<pre>curl ' + esc(base) + '/v1/chat/completions \\',
      '  -H "Authorization: Bearer sk-..." -H "content-type: application/json" \\',
      '  -d \'{"model":"local/MODEL","messages":[{"role":"user","content":"你好"}]}\'</pre>',
      '<h2>在售模型</h2><table><tr><th>id</th><th>名称</th><th>状态</th><th>输入 / 输出（积分每百万 token）</th></tr>' + rows + '</table>',
      trial.enabled
        ? `<h2>免费试用</h2><p>每把密钥送 ${esc(trial.credits)} 积分，日上限 ${esc(trial.dailyQuota)}，${esc(trial.rpm)} 次/分。</p>`
          + `<pre>curl -X POST ${esc(base)}/v1/trial -H 'content-type: application/json' -d '{"email":"you@example.com"}'</pre>`
        : '',
      buy.enabled
        ? `<h2>买更多积分</h2><p>${buy.note ? esc(buy.note) + '。' : ''}打开 <a href="/buy">/buy</a> 选套餐下单，转账后卖家确认收款，密钥在页面上只显示一次。</p>`
        : '',
      '<h2>余额与自助服务</h2>',
      `<p>带同一把密钥调用 <code>GET /v1/me</code> 可查余额、额度、累计用量和这把密钥的价格；<code>GET /v1/statement</code> 返回 Markdown 对账单。不想写代码就打开 <a href="/try">/try</a> 发一句话试试，<a href="/account">/account</a> 看余额与对账单；还没有密钥就先看上面的免费试用，或到 <a href="/buy">/buy</a> 买。</p>`,
      '<h2>服务说明</h2>',
      '<ul>',
      '  <li>模型跑在本机显卡上，同一时刻只处理一个请求：多出来的请求在模型侧排队，不会丢。</li>',
      '  <li>卖家可以给每把密钥设并发上限，超出的请求立刻返回 <code>429 too_many_inflight</code>（带 <code>retry-after</code>），这样别人的对话不会被你的批处理堵住。</li>',
      '  <li>流式与非流式都支持；非流式响应头 <code>x-sale-credits</code> 是本次花费、<code>x-sale-balance</code> 是剩余额度。</li>',
      '  <li>中途断开连接不计费：已经吐出的 token 才计价，没人看的回答不烧钱。</li>',
      '  <li>不计量（没设余额）的密钥不扣费；本分钟剩余次数在 <code>x-ratelimit-*</code> 响应头里。</li>',
      '  <li>浏览器直接调用需要卖家把来源加进跨域清单；没加时页面会看到 CORS 报错，不是密钥的问题。</li>',
      '</ul>',
      '<h2>错误码</h2>',
      '<table><tr><th>code</th><th>HTTP</th><th>含义</th></tr>' +
        '<tr><td><code>missing_key</code> / <code>invalid_key</code></td><td>401</td><td>没带密钥，或密钥已停用</td></tr>' +
        '<tr><td><code>insufficient_credits</code></td><td>402</td><td>余额用完，需要充值</td></tr>' +
        '<tr><td><code>model_not_allowed</code></td><td>403</td><td>这把密钥不能调用该模型</td></tr>' +
        '<tr><td><code>quota_exhausted</code> / <code>daily_quota_exhausted</code></td><td>403</td><td>周期或今日额度用完</td></tr>' +
        '<tr><td><code>model_not_found</code></td><td>404</td><td>模型不存在或没在跑</td></tr>' +
        '<tr><td><code>too_large</code></td><td>413</td><td>请求体超过卖家设定的上限</td></tr>' +
        '<tr><td><code>rate_limited</code> / <code>too_many_inflight</code></td><td>429</td><td>超出每分钟次数或在途请求上限</td></tr>' +
        '<tr><td><code>queue_full</code></td><td>503</td><td>本店同时在途请求已满，按 <code>retry-after</code> 秒后重试</td></tr>' +
        '<tr><td><code>cors_origin</code></td><td>403</td><td>这个网页的来源不在卖家的跨域清单里</td></tr>' +
      '<tr><td><code>upstream_timeout</code></td><td>504</td><td>模型在超时时间内没有回应</td></tr>' +
        '<tr><td><code>key_expired</code></td><td>403</td><td>密钥到期了，联系卖家续期（余额和对账单仍可查看）</td></tr>' +
          '<tr><td><code>upstream_auth</code></td><td>502</td><td>本机模型拒绝了插件持有的密钥（卖家侧问题，不是你的密钥）</td></tr>' +
      '</table>',
    ].join('\n')
  }


  /**
   * One page where a buyer pastes the key and gets a real answer, with the
   * price of that answer. Everything happens same-origin against the real
   * /v1/chat/completions route, so this page cannot drift from the API: if
   * the call works here it works in their SDK, and the credits shown are the
   * credits actually charged.
   */
  const saleTryPage = (state = {}) => {
    const esc = (value) => String(value ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch])
    const options = (state.models ?? [])
      .map((m) => `<option value="local/${esc(m.id)}">local/${esc(m.id)} · ${esc(m.name)}${running.has(m.id) ? "" : "（已停止）"}</option>`)
      .join('')
    return [
      "<!doctype html><meta charset=\"utf-8\"><title>试一次 · Lain42</title>",
      "<style>body{font:15px/1.6 system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 20px;color:#111}",
      "label{display:block;margin-top:14px;font-weight:600}input,select,textarea{width:100%;padding:8px;font:inherit;border:1px solid #d4d4d8;border-radius:6px;box-sizing:border-box}",
      "textarea{min-height:80px}button{margin-top:14px;padding:9px 18px;font:inherit;border:0;border-radius:6px;background:#18181b;color:#fff;cursor:pointer}",
      "button:disabled{opacity:.5;cursor:default}pre{background:#f4f4f5;border-radius:6px;padding:12px;white-space:pre-wrap;min-height:40px}",
      ".meta{margin-top:10px;color:#52525b;font-size:14px}.err{color:#b91c1c}</style>",
      "<h1>试一次</h1>",
      "<p>把你的密钥粘进来，说一句话，看回答和这次花了多少积分。密钥只留在这个页面里，不写 localStorage，也不发到别处。</p>",
      "<label>密钥</label><input id=\"key\" type=\"password\" placeholder=\"sk-lkr_…\" autocomplete=\"off\">",
      "<label>模型</label><select id=\"model\">" + (options || "<option>还没有可售模型</option>") + "</select>",
      "<label>说点什么</label><textarea id=\"prompt\">用一句话介绍你自己，并说明你是什么模型。</textarea>",
      "<button id=\"go\">发送</button>",
      "<pre id=\"out\">回答会出现在这里。</pre>",
      "<div class=\"meta\" id=\"meta\"></div>",
      "<script>",
      "var go = document.getElementById(\"go\")",
      "var out = document.getElementById(\"out\")",
      "var meta = document.getElementById(\"meta\")",
      "function show(text, isError) { out.textContent = text; out.className = isError ? \"err\" : \"\" }",
      "go.addEventListener(\"click\", async function () {",
      "  var key = document.getElementById(\"key\").value.trim()",
      "  if (!key) return show(\"先粘一把密钥。\", true)",
      "  var model = document.getElementById(\"model\").value",
      "  var prompt = document.getElementById(\"prompt\").value",
      "  go.disabled = true",
      "  meta.textContent = \"发送中…\"",
      "  try {",
      "    var res = await fetch(\"/v1/chat/completions\", {",
      "      method: \"POST\",",
      "      headers: { \"authorization\": \"Bearer \" + key, \"content-type\": \"application/json\" },",
      "      body: JSON.stringify({ model: model, messages: [{ role: \"user\", content: prompt }], max_tokens: 256, stream: false })",
      "    })",
      "    var text = await res.text()",
      "    var data = null",
      "    try { data = JSON.parse(text) } catch (error) { data = null }",
      "    if (!res.ok) {",
      "      show(text, true)",
      "      var code = data && data.error ? data.error.code + \"（HTTP \" + res.status + \"）\" : \"HTTP \" + res.status",
      "      return (meta.textContent = \"失败：\" + code)",
      "    }",
      "    var choice = data && data.choices && data.choices[0] ? data.choices[0].message : null",
      "    show((choice && (choice.content || choice.reasoning_content)) || \"（模型没有返回正文）\")",
      "    var used = res.headers.get(\"x-sale-credits\")",
      "    var left = res.headers.get(\"x-sale-balance\")",
      "    var parts = []",
      "    if (used !== null) parts.push(\"这次 \" + used + \" 积分\")",
      "    if (left !== null) parts.push(\"剩余 \" + left + \" 积分\")",
      "    meta.textContent = parts.length ? parts.join(\" · \") : \"这把密钥不计量，不扣费。\"",
      "    var me = await fetch(\"/v1/me\", { headers: { authorization: \"Bearer \" + key } })",
      "    if (me.ok) {",
      "      var info = await me.json()",
      "      meta.textContent += \" · 累计 \" + info.requests + \" 次调用\"",
      "    }",
      "  } catch (error) { show(String(error), true); meta.textContent = \"请求没发出去\" }",
      "  finally { go.disabled = false }",
      "})",
      "</script>",
    ].join('\n')
  }
  /**
   * A page where a customer pastes their key and sees the balance without
   * writing any code. The key stays in the browser: it is only used for a
   * same-origin fetch to /v1/me.
   */
  const saleAccountPage = (state = {}) => [
    '<!doctype html><meta charset="utf-8"><title>我的额度 · Lain42</title>',
    '<style>body{font:15px/1.6 system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 20px;color:#111}',
    'input{width:100%;padding:8px;font:inherit;border:1px solid #d4d4d8;border-radius:6px}',
    'button{margin-top:10px;padding:8px 16px;font:inherit;border:0;border-radius:6px;background:#18181b;color:#fff;cursor:pointer}',
    'table{border-collapse:collapse;width:100%;margin-top:16px}td,th{border-bottom:1px solid #e4e4e7;padding:6px 8px;text-align:left}',
    '.muted{color:#71717a}.err{color:#b91c1c}pre{background:#fafafa;border:1px solid #e4e4e7;border-radius:6px;padding:12px;overflow:auto;white-space:pre-wrap}</style>',
    '<h1>我的额度</h1><p class="muted">粘贴你的 <code>sk-</code> 密钥，只在本页内存里用，不会发往别处。</p>',
    topupNoteOf(state) ? `<p><strong>充值方式：</strong>${topupNoteOf(state).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])}</p>` : '',
    '<input id="key" placeholder="sk-..." autocomplete="off">',
    '<button id="go">查询</button> <button id="stmt">对账单</button> <button id="rot">换一把密钥</button><div id="out"></div>',
    // Rotation is the customer own emergency exit: a leaked key must not wait
    // for the seller, and the balance has to survive the swap.
    'document.getElementById("rot").onclick = async () => {',
    '  const key = document.getElementById("key").value.trim()',
    '  if (!key) return',
    '  if (!confirm("旧密钥会立即失效，余额和用量不变。继续？")) return',
    '  out.innerHTML = "<p class=muted>换密钥…</p>"',
    '  try {',
    '    const res = await fetch("/v1/rotate", { method: "POST", headers: { authorization: "Bearer " + key } })',
    '    const data = await res.json()',
    '    if (!res.ok) { out.innerHTML = `<p class=err>${(data.error && data.error.message) || res.status}</p>`; return }',
    '    document.getElementById("key").value = data.key',
    '    out.innerHTML = `<p>新密钥（只显示这一次，已填进上面的输入框）：</p><pre>${data.key}</pre><p class=muted>${data.hint}</p>`',
    '  } catch (error) { out.innerHTML = `<p class=err>${error.message}</p>` }',
    '}',
    '<script>',
    'const out = document.getElementById("out")',
    'document.getElementById("go").onclick = async () => {',
    '  const key = document.getElementById("key").value.trim()',
    '  if (!key) return',
    '  out.innerHTML = "<p class=muted>查询中…</p>"',
    '  try {',
    '    const res = await fetch("/v1/me", { headers: { authorization: "Bearer " + key } })',
    '    const data = await res.json()',
    '    if (!res.ok) { out.innerHTML = `<p class=err>${data.error || res.status}</p>`; return }',
    '    const fmt = (v) => (v === null || v === undefined ? "不限" : Number(v).toFixed(6))',
    '    out.innerHTML = "<table>" + [',
    '      ["客户", data.label], ["余额", fmt(data.credits)], ["周期额度", fmt(data.quota)], ["本周期已用", fmt(data.spent)],',
    '      ["日额度", fmt(data.daily_quota)], ["今日已用", fmt(data.daily_spent)], ["每分钟上限", data.rpm || "不限"],',
    '      ["累计调用", data.requests], ["tokens 入/出", (data.tokens || [0, 0]).join(" / ")],',
    '      ["充值方式", data.topup_note || "-"],',
    '    ].map(([k, v]) => `<tr><th>${k}</th><td>${v === null || v === undefined ? "-" : v}</td></tr>`).join("") + "</table>"',
    '  } catch (error) { out.innerHTML = `<p class=err>${error.message}</p>` }',
    '}',
    // Same builder as the seller's panel: whatever the customer reads here is
    // exactly what the seller would hand over.
    'document.getElementById("stmt").onclick = async () => {',
    '  const key = document.getElementById("key").value.trim()',
    '  if (!key) return',
    '  out.innerHTML = "<p class=muted>取对账单…</p>"',
    '  try {',
    '    const res = await fetch("/v1/statement", { headers: { authorization: "Bearer " + key } })',
    '    const text = await res.text()',
    '    out.innerHTML = res.ok ? `<pre>${text.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c])}</pre>` : `<p class=err>${text}</p>`',
    '  } catch (error) { out.innerHTML = `<p class=err>${error.message}</p>` }',
    '}',
    '</script>',
  ].join('\n')

  const trialCfg = (state) => {
    const saved = state.saleTrial && typeof state.saleTrial === 'object' ? state.saleTrial : {}
    return {
      enabled: Boolean(saved.enabled ?? cfg.saleTrial),
      credits: Number(saved.credits ?? cfg.saleTrialCredits ?? 0.5),
      dailyQuota: Number(saved.dailyQuota ?? cfg.saleTrialDaily ?? 0.1),
      rpm: Number(saved.rpm ?? cfg.saleTrialRpm ?? 5),
      perIpMs: Number(saved.perIpMs ?? cfg.saleTrialPerIpMs ?? 86400000),
      days: Number(saved.days ?? cfg.saleTrialDays ?? 7),
    }
  }

  const saleTrialRoute = async (req, res) => {
    try {
      const state = load()
      const trial = trialCfg(state)
      const offer = {
        object: 'trial',
        enabled: trial.enabled,
        credits: trial.credits,
        daily_quota: trial.dailyQuota,
        rpm: trial.rpm,
        days: trial.days,
        models: state.models.map((m) => ({ id: 'local/' + m.id, ready: running.has(m.id) })),
        note: 'POST {"email":"you@example.com"} 领取一次性试用密钥；未开启时返回 403。',
      }
      if (req.method === 'GET') return saleSend(res, 200, offer)
      if (req.method !== 'POST') {
        return saleError(res, { status: 405, code: 'method_not_allowed', message: 'GET 看试用信息，POST 领取密钥' })
      }
      if (!trial.enabled) return saleError(res, { status: 403, code: 'trial_disabled', message: '这个站点没有开放试用密钥' })
      let body = {}
      try {
        body = JSON.parse((await readBody(req, 16 * 1024)) || '{}')
      } catch {
        return saleError(res, { status: 400, code: 'bad_json', message: '请求体要是 JSON，例如 {"email":"you@example.com"}' })
      }
      const email = String(body?.email ?? '').trim()
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return saleError(res, { status: 400, code: 'bad_email', message: '请填写邮箱，例如 you@example.com' })
      }
      const ip = saleClientIp(req)
      // Only the digest is kept: a trial list is not a mailing list.
      const emailKey = trialEmailKey(email)
      const trials = Array.isArray(state.saleTrials) ? state.saleTrials : (state.saleTrials = [])
      const blocked = trialBlocked(trials, ip, emailKey, Date.now(), trial.perIpMs)
      if (blocked === 'email_used') return saleError(res, { status: 409, code: 'trial_email_used', message: '这个邮箱已经领过试用密钥了' })
      if (blocked === 'ip_used') return saleError(res, { status: 429, code: 'trial_ip_used', message: '这个地址今天已经领过试用密钥了，明天再来' })
      const made = saleKeyMake(state, {
        label: '试用 ' + ip,
        credits: trial.credits,
        dailyQuota: trial.dailyQuota,
        rpm: trial.rpm,
        models: [],
        days: trial.days,
      })
      trials.push({ at: Date.now(), ip, emailKey, keyId: made.entry.id })
      if (trials.length > 2000) state.saleTrials = trials.slice(-1000)
      save(state)
      const base = state.salePublicUrl || cfg.salePublicUrl || saleAddresses()[0]
      return saleSend(res, 200, {
        object: 'trial',
        key: made.raw,
        base_url: base,
        credits: trial.credits,
        daily_quota: trial.dailyQuota,
        rpm: trial.rpm,
        days: trial.days,
        expires_at: made.entry.expiresAt ? new Date(made.entry.expiresAt).toISOString() : null,
        models: state.models.map((m) => 'local/' + m.id),
        note: `密钥只显示这一次；余额用完、日额度用完或 ${trial.days} 天后失效。`,
      })
    } catch (error) {
      return saleError(res, { status: 500, code: 'trial_failed', message: String(error?.message ?? error) })
    }
  }

  const buyCfg = (state) => {
    const buy = state.saleBuy && typeof state.saleBuy === 'object' ? state.saleBuy : {}
    return {
      enabled: Boolean(buy.enabled ?? cfg.saleBuy),
      note: typeof buy.note === 'string' ? buy.note : String(cfg.saleBuyNote ?? ''),
      plans: salePlanList(buy.plans ?? cfg.saleBuyPlans),
    }
  }

  const saleBuyPage = (state) => {
    const buy = buyCfg(state)
    const esc = (value) => String(value ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch])
    // A closed shop should say so on its own page: the form would only fail
    // after the customer typed an address and picked a plan.
    if (!buy.enabled) {
      return [
        '<!doctype html><meta charset="utf-8"><title>暂未开放购买</title>',
        '<style>body{font:15px/1.6 system-ui,sans-serif;max-width:560px;margin:60px auto;padding:0 16px;color:#1b1b1f}</style>',
        '<h1>暂未开放购买</h1>',
        '<p>这个站点目前没有开放自助购买。如果你已经付款，直接联系卖家补发密钥即可。</p>',
        '<p><a href="/">看看价格</a> · <a href="/account">查余额</a></p>',
      ].join('')
    }
    const rows = buy.plans
      .map((one, index) => '<label class="plan"><input type="radio" name="plan" value="' + esc(one.credits) + '"' + (index === 0 ? ' checked' : '') + '> ' + esc(one.credits) + ' 积分 · ' + esc(one.yuan) + ' 元</label>')
      .join('')
    return [
      '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
      '<title>购买积分</title>',
      '<style>body{font:15px/1.6 system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 16px;color:#1b1b1f}',
      'h1{font-size:20px}code,pre{background:#f4f4f6;border-radius:6px}pre{padding:10px;overflow:auto}',
      '.plan{display:block;margin:6px 0}input[type=email],input[type=text]{width:100%;padding:8px;box-sizing:border-box;margin-top:6px}',
      'button{padding:8px 16px;margin-top:10px}.muted{color:#666;font-size:13px}</style>',
      '<h1>购买积分</h1>',
      buy.note ? '<p>付款方式：' + esc(buy.note) + '</p>' : '<p class="muted">卖家还没填付款方式，先下单再联系。</p>',
      '<form id="buy">' + rows,
      '<input type="email" id="email" placeholder="you@example.com" required>',
      '<button type="submit">下单</button></form>',
      '<pre id="out" hidden></pre>',
      '<h2 style="font-size:16px">已付款？查订单</h2>',
      '<form id="query"><input type="text" id="order" placeholder="订单号 ORD...">',
      '<input type="email" id="qemail" placeholder="下单用的邮箱">',
      '<button type="submit">查询</button>',
      '<button type="button" id="wait">付款后自动等密钥</button></form>',
      '<pre id="qout" hidden></pre>',      '<script>',
      'var post = function (body) { return fetch("/v1/buy", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(function (r) { return r.json() }) };',
      'var show = function (node, data) {',
      '  node.hidden = false;',
      '  if (!data || data.error) { node.textContent = (data && data.error && data.error.message) || "请求失败"; return }',
      '  var lines = [];',
      '  if (data.key) lines.push("密钥（只显示一次，请立刻保存）：" + data.key);',
      '  if (data.order) lines.push("订单 " + data.order.id + " · " + data.order.status + " · " + data.order.credits + " 积分 / " + data.order.yuan + " 元");',
      '  if (data.pay) lines.push("付款方式：" + data.pay);',
      '  if (data.note) lines.push(data.note);',
      '  node.textContent = lines.join("\\n\\n") || JSON.stringify(data, null, 2);',
      '};',
      'document.getElementById("buy").addEventListener("submit", function (event) {',
      '  event.preventDefault();',
      '  var plan = document.querySelector("input[name=plan]:checked");',
      '  post({ email: document.getElementById("email").value, credits: Number(plan ? plan.value : 0) }).then(function (data) { show(document.getElementById("out"), data) });',
      '});',
      'document.getElementById("wait").addEventListener("click", function () {',
      '  var node = document.getElementById("qout");',
      '  var order = document.getElementById("order").value.trim();',
      '  var mail = document.getElementById("qemail").value.trim();',
      '  if (!order) { node.hidden = false; node.textContent = "先填订单号，再点这个按钮"; return }',
      '  var tries = 0;',
      '  node.hidden = false;',
      '  node.textContent = "正在等卖家确认收款，确认后密钥会自动出现（最多 10 分钟）…";',
      '  var timer = setInterval(function () {',
      '    tries += 1;',
      '    post({ query: order, email: mail }).then(function (data) {',
      '      if (data.key) { clearInterval(timer); show(node, data); return }',
      '      if (data.error) { clearInterval(timer); show(node, data) }',
      '      else if (tries >= 75) { clearInterval(timer); node.textContent = "等了 10 分钟还没确认收款，稍后再来查一次吧。" }',
      '    }).catch(function () {});',
      '  }, 8000);',
      '});',
      'document.getElementById("query").addEventListener("submit", function (event) {',
      '  event.preventDefault();',
      '  post({ query: document.getElementById("order").value, email: document.getElementById("qemail").value }).then(function (data) { show(document.getElementById("qout"), data) });',
      '});',
      '<' + '/script>',
    ].join('')
  }
  const expireHours = (state) => {
    const hours = Number(state?.orderExpireHours ?? cfg.orderExpireHours ?? 48)
    return Number.isFinite(hours) && hours > 0 ? hours : 48
  }
  /** Mark stale pending orders as expired. Returns how many changed. */
  const expireOrders = (state, now = Date.now()) => {
    const ids = saleOrderExpire(state.saleOrders, { now, hours: expireHours(state) })
    if (!ids.length) return 0
    const set = new Set(ids)
    for (const order of state.saleOrders) {
      if (!set.has(order.id)) continue
      order.status = 'expired'
      order.expiredAt = now
    }
    return ids.length
  }
  // ---- order notifications ---------------------------------------------

  const saleNotifyConf = (state) => ({
    url: String(state.saleNotifyUrl ?? cfg.saleNotifyUrl ?? '').trim(),
    format: String(state.saleNotifyFormat ?? cfg.saleNotifyFormat ?? 'json') === 'text' ? 'text' : 'json',
  })

  /**
   * POST the new order to whatever the seller uses (Bark, ntfy, Server酱, a
   * tiny webhook). One attempt, short timeout: a customer's checkout must not
   * hang because a phone is offline, and the seller still has `--orders`.
   */
  const notifyOrder = async (state, order) => {
    const conf = saleNotifyConf(state)
    if (!conf.url) return null
    const notice = orderNotice({
      order,
      note: buyCfg(state).note,
      publicUrl: state.salePublicUrl || cfg.salePublicUrl || '',
    })
    const started = Date.now()
    const result = { at: started, ok: false, status: 0, error: '', ms: 0, orderId: String(order?.id ?? '') }
    try {
      const answer = await fetch(conf.url, {
        method: 'POST',
        headers: { 'content-type': conf.format === 'text' ? 'text/plain; charset=utf-8' : 'application/json' },
        body: conf.format === 'text' ? notice.text : JSON.stringify(notice.payload),
        signal: AbortSignal.timeout(Number(cfg.saleNotifyTimeoutMs ?? 6000)),
      })
      result.status = answer.status
      result.ok = answer.ok
      if (!answer.ok) result.error = 'HTTP ' + answer.status
    } catch (error) {
      result.error = String(error?.message ?? error)
    }
    result.ms = Date.now() - started
    try {
      const fresh = load()
      fresh.saleNotifyLast = result
      save(fresh)
    } catch {
      /* a failed note must not break anything else */
    }
    return result
  }

  const saleDigestConf = (state) => ({
    at: String(state.saleDigestAt ?? cfg.saleDigestAt ?? '').trim(),
    last: state.saleDigestLast ?? null,
  })

  /**
   * One line of shop state to the seller's phone, once a day.
   *
   * The panel already prints the brief; this pushes the same `saleBrief` text out,
   * so a seller who never opens the window still knows yesterday made money. It
   * reuses the order webhook: one URL to configure, one thing to keep alive.
   */
  const sendDigest = async (state, options = {}) => {
    const conf = saleDigestConf(state)
    // A manual send counts as today's report: posting it twice in one day is
    // noise, and the seller already read it.
    const stamp = new Date()
    const today = `${stamp.getFullYear()}-${String(stamp.getMonth() + 1).padStart(2, '0')}-${String(stamp.getDate()).padStart(2, '0')}`
    const due = options.force ? today : saleDigestDue(conf.last?.day ?? '', conf.at)
    if (!due) return null
    const hook = saleNotifyConf(state)
    const brief = saleBrief({ rows: saleLedgerRows(), keys: saleKeys(state), orders: state.saleOrders ?? [] })
    const result = { at: Date.now(), day: due, ok: false, status: 0, error: '', ms: 0, sent: false }
    if (!hook.url) {
      result.error = '没有配置通知地址'
    } else {
      const started = Date.now()
      try {
        const answer = await fetch(hook.url, {
          method: 'POST',
          headers: { 'content-type': hook.format === 'text' ? 'text/plain; charset=utf-8' : 'application/json' },
          body: hook.format === 'text' ? brief.text : JSON.stringify({ event: 'shop.digest', day: due, text: brief.text }),
          signal: AbortSignal.timeout(Number(cfg.saleNotifyTimeoutMs ?? 6000)),
        })
        result.status = answer.status
        result.ok = answer.ok
        result.sent = true
        if (!answer.ok) result.error = 'HTTP ' + answer.status
      } catch (error) {
        result.error = String(error?.message ?? error)
      }
      result.ms = Date.now() - started
    }
    try {
      const fresh = load()
      fresh.saleDigestLast = result
      save(fresh)
    } catch {
      /* a failed note must not break the shop */
    }
    return result
  }
  const saleBuyRoute = async (req, res) => {
    try {
      const state = load()
      const buy = buyCfg(state)
      if (!buy.enabled) return saleError(res, { status: 403, code: 'buy_disabled', message: '这个站点没有开放自助购买，请联系卖家' })
      let body = {}
      try {
        body = JSON.parse((await readBody(req, 16 * 1024)) || '{}')
      } catch {
        return saleError(res, { status: 400, code: 'bad_json', message: '请求体要是 JSON' })
      }
      if (!Array.isArray(state.saleOrders)) state.saleOrders = []
      const orders = state.saleOrders
      // Close orders nobody paid for before counting them. A customer who
      // filled three carts last week and never paid could otherwise never
      // buy: the limit is about live orders, not about history.
      if (expireOrders(state)) save(state)
      const email = String(body?.email ?? '').trim().toLowerCase()
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return saleError(res, { status: 400, code: 'bad_email', message: '请填写邮箱，例如 you@example.com' })
      }
      const emailKey = trialEmailKey(email)
      // Orders keep a hint, not the address: the seller must recognise who paid,
      // and a leaked orders file should not double as a mailing list.
      const hint = email.replace(/^(.{1,2}).*(@.*)$/, '$1***$2')
      const query = typeof body?.query === 'string' ? body.query.trim().toUpperCase() : ''
      if (query) {
        const order = orders.find((one) => one.id === query && one.emailKey === emailKey)
        if (!order) return saleError(res, { status: 404, code: 'order_not_found', message: '订单号或邮箱对不上' })
        const key = saleOrderTake(order)
        if (key) save(state)
        return saleSend(res, 200, {
          ok: true,
          order: { id: order.id, status: order.status, credits: order.credits, yuan: order.yuan, at: order.at, paidAt: order.paidAt ?? null, expiredAt: order.expiredAt ?? null },
          key: key ?? null,
          note: key
            ? '密钥只显示这一次，请立刻保存。'
            : order.status === 'paid'
              ? '这把订单的密钥已经显示过了；忘了就联系卖家。'
              : order.status === 'expired'
                ? '这个订单超过 ' + expireHours(state) + ' 小时没收到付款，已自动关闭。钱如果已经付了，联系卖家仍能补发；否则重新下单即可。'
                : order.status === 'cancelled'
                  ? '这个订单已经取消了。'
                  : '还没确认收款，付款后联系卖家确认。',
        })
      }
      const plan = salePlanOf(buy.plans, body?.credits)
      if (!plan) return saleError(res, { status: 400, code: 'bad_plan', message: '请选择页面上公布的套餐' })
      const mine = orders.filter((one) => one.emailKey === emailKey && one.status === 'pending')
      if (mine.length >= 3) {
        return saleError(res, { status: 429, code: 'too_many_orders', message: '你还有 3 个没付款的订单，先付款或联系卖家' })
      }
      const order = {
        id: saleOrderId(),
        emailKey,
        emailHint: hint,
        credits: plan.credits,
        yuan: plan.yuan,
        status: 'pending',
        at: Date.now(),
      }
      orders.push(order)
      if (orders.length > SALE_ORDER_MAX) state.saleOrders = orders.slice(-SALE_ORDER_MAX)
      save(state)
      // Fire and forget: the customer must not wait for a phone to buzz.
      void notifyOrder(state, order).catch(() => {})
      return saleSend(res, 200, {
        ok: true,
        order: { id: order.id, status: order.status, credits: order.credits, yuan: order.yuan, at: order.at },
        pay: buy.note,
        note: '记下订单号，付款后点「查询」取密钥；卖家确认收款之前查询会显示 pending。',
      })
    } catch (error) {
      return saleError(res, { status: 500, code: 'buy_failed', message: String(error?.message ?? error) })
    }
  }
  const saleState = () => {
    const state = load()
    const view = {
      enabled: Boolean(saleServer),
      port: saleServer?.address()?.port ?? cfg.salePort,
      urls: saleAddresses(),
      tls: saleTlsActive,
      tlsError: saleTlsError,
      // What customers should dial: a reverse-proxied https origin when the
      // seller set one, the LAN addresses otherwise.
      publicUrl: state.salePublicUrl || cfg.salePublicUrl || '',
      pricing: salePrice(state),
      topupNote: state.saleTopupNote ?? cfg.saleTopupNote ?? '',
      autoStart: saleAutoStartOn(state),
    swapIdleMs: Number(state.saleSwapIdleMs ?? cfg.saleSwapIdleMs ?? 0),
      queue: {
        max: Number(state.saleMaxInflight ?? cfg.saleMaxInflight ?? 0),
        live: [...saleInflight.values()].reduce((sum, n) => sum + n, 0),
      },
      cors: String(state.saleCors ?? cfg.saleCors ?? ''),
      keys: saleKeys(state).map(saleView),
      topups: (Array.isArray(state.saleTopups) ? state.saleTopups : []).slice(-20).reverse(),
      // What /v1/models will answer, so the panel can show the same list.
      catalog: state.models.map((m) => ({ id: 'local/' + m.id, name: m.name, ready: running.has(m.id) })),
      buy: {
        ...buyCfg(state),
        pending: (Array.isArray(state.saleOrders) ? state.saleOrders : []).filter((one) => one.status === 'pending').length,
        paid: (Array.isArray(state.saleOrders) ? state.saleOrders : []).filter((one) => one.status === 'paid').length,
      },
      // Uptime insurance: the panel shows whether a crashed model is being
      // brought back, and when the supervisor gave up.
      restart: {
        auto: state.autoRestart !== false,
        last: state.lastRestart ?? null,
        stopped: state.restartStopped ?? null,
      },
      notify: {
        ...saleNotifyConf(state),
        last: state.saleNotifyLast ?? null,
      },
      digest: saleDigestConf(state),
      trial: {
        ...trialCfg(state),
        issued: Array.isArray(state.saleTrials) ? state.saleTrials.length : 0,
        recent: (Array.isArray(state.saleTrials) ? state.saleTrials : []).slice(-20).reverse().map((row) => ({
          at: row.at,
          ip: row.ip,
          keyId: row.keyId,
        })),
      },
    }
    // Whether the binary is there decides the very first checklist step, and the
    // sale tab is the tab a new seller opens first.
    view.serverExeFound = Boolean(resolveServerExe(cfg, storeDir))
    view.readiness = saleReadiness(view)
    // 'It does not work' is usually a 401/402/429. The ledger only records paid
    // calls, so the failures live in memory and expire on their own.
    view.failures = saleFailureSummary(saleFailures)
    return view
  }

  // ---- relay / provider onboarding ------------------------------------

  /**
   * Normalize an endpoint root so both `https://host/relay` and
   * `https://host/relay/` reach `https://host/relay/v1`.
   */
  const endpointBase = (raw) => {
    let text = String(raw ?? '').trim()
    if (!text) throw new Error('请填写中转站地址，例如 https://dev.lain42.top/relay/v1')
    if (!/^https?:\/\//i.test(text)) text = `https://${text}`
    text = text.replace(/\/+$/, '')
    if (!/\/v1$/i.test(text)) text += '/v1'
    return text
  }

  /**
   * Provider ids address credential records, so they follow the record
   * grammar: lowercase and hyphen-separated.
   */
  const providerIdOf = (raw) => {
    const id = String(raw ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    if (!id) throw new Error('供应商 id 不能为空，示例：devlain42')
    return id
  }

  /** Read the endpoint's model catalogue. Public relays answer without a key. */
  const fetchEndpointModels = async (base, key, timeoutMs = 20000) => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const response = await fetch(`${base}/models`, {
        headers: { accept: 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) },
        signal: controller.signal,
      })
      const text = await response.text()
      if (!response.ok) {
        const hint = response.status === 401 || response.status === 403
          ? '（这个端点需要密钥，请在「密钥」里填写，或先写进凭据库）'
          : ` ${text.slice(0, 120)}`
        throw new Error(`拉取模型清单失败：HTTP ${response.status}${hint}`)
      }
      let body
      try {
        body = JSON.parse(text)
      } catch {
        throw new Error(`拉取模型清单失败：${base}/models 返回的不是 JSON（这个地址不是 OpenAI 兼容端点？）`)
      }
      const list = Array.isArray(body) ? body : body?.data
      if (!Array.isArray(list)) throw new Error('模型清单里没有 data 数组')
      return list.map((item) => String(item?.id ?? '').trim()).filter(Boolean)
    } finally {
      clearTimeout(timer)
    }
  }

  /**
   * One short chat turn against the endpoint, so "connected" means "answered",
   * not "the model list parsed". Throws on any non-2xx or empty reply.
   */
  const verifyEndpoint = async (base, key, model, timeoutMs = 30000) => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    const started = Date.now()
    try {
      const response = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: '只回复两个字：在线' }],
          // Reasoning models spend the whole budget on thinking and then answer
          // nothing, which the relay reports as "neither text nor tool calls".
          // 64 leaves room for the thinking block plus a short reply.
          max_tokens: 64,
          stream: false,
        }),
        signal: controller.signal,
      })
      const text = await response.text()
      if (!response.ok) throw new Error(`HTTP ${response.status} ${text.slice(0, 120)}`)
      const body = JSON.parse(text)
      const message = body?.choices?.[0]?.message ?? {}
      const reply = String(message.content ?? '').trim()
        || String(message.reasoning_content ?? message.reasoning ?? '').trim()
        || (message.tool_calls?.length ? '(tool call)' : '')
      if (!reply) throw new Error('返回内容为空')
      return { model, reply: reply.slice(0, 40), ms: Date.now() - started, tokens: body?.usage?.total_tokens ?? null }
    } finally {
      clearTimeout(timer)
    }
  }

  /**
   * Turn any OpenAI-compatible endpoint into a provider row, live.
   *
   * The config editor applies the write to the running profile, and the
   * credential service notifies `llm-pi-ai`, so the models show up in the
   * picker without restarting DSH. The key is written to the credential store
   * under `<ID>_API_KEY` and only that name lands in the config file.
   */
  const connectProvider = async (args) => {
    const editor = ctx.get('configEditor')
    if (!editor) return { ok: false, error: '这个 profile 没有配置编辑器，无法接入供应商' }
    const target = editor.entries().find((entry) => entry.options?.id === 'llm-pi-ai')
    if (!target) return { ok: false, error: '找不到 llm-pi-ai 配置行，无法接入供应商' }

    const base = endpointBase(args.url || cfg.relayUrl)
    const id = providerIdOf(args.id || 'relay')
    const keyEnv = `${id.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}_API_KEY`
    const credentials = ctx.get('credentials')
    const typed = String(args.key ?? '').trim()

    if (typed) {
      if (!credentials) return { ok: false, error: '这个 profile 没有凭据服务，无法保存密钥' }
      try {
        await credentials.set(keyEnv, typed)
      } catch (error) {
        return { ok: false, error: `写入凭据库失败：${String(error?.message ?? error)}` }
      }
    }
    // resolve() may hand back the secret directly or a descriptor wrapping it.
    const resolved = credentials?.resolve ? await credentials.resolve(keyEnv) : undefined
    const stored = typed || (typeof resolved === 'string' ? resolved : resolved?.value) || ''

    const all = await fetchEndpointModels(base, stored)
    const chat = all.filter((model) => !NON_CHAT_MODEL.test(model))
    const max = Number(args.max) || 0
    const picked = max > 0 ? chat.slice(0, max) : chat
    if (!picked.length) return { ok: false, error: `${base} 上没有可用的对话模型` }
    const models = picked.map((model) => ({ id: model, name: model }))

    // Replace the identity fields but keep whatever else the row carries:
    // retryPolicy, headers, compat and context defaults are usually hand-tuned,
    // and a model-list refresh has no business deleting them.
    const previous = editor.entries()
      .find((entry) => entry.options?.id === 'llm-pi-ai')?.value?.providers?.[id] ?? {}
    const row = {
      ...previous,
      displayName: String(args.name || id),
      apiKeyEnv: keyEnv,
      api: 'openai-completions',
      baseURL: base,
      models,
    }
    const kept = Object.keys(previous).filter((name) => !['displayName', 'apiKeyEnv', 'api', 'baseURL', 'models'].includes(name))

    await editor.edit(target, (current) => ({
      ...(current ?? {}),
      providers: {
        ...(current?.providers ?? {}),
        [id]: row,
      },
    }))

    // Verify after the write: a failing chat means the row exists but cannot
    // answer, which is exactly what the caller needs to know.
    let verified = null
    const verifyErrors = []
    if (args.verify !== false && stored) {
      // A relay fronts many upstreams and any single one can be down; try a few
      // before calling the whole endpoint broken.
      for (const candidate of models.slice(0, 4)) {
        try {
          verified = await verifyEndpoint(base, stored, candidate.id)
          break
        } catch (error) {
          verifyErrors.push(`${candidate.id}: ${String(error?.message ?? error).slice(0, 80)}`)
        }
      }
    }
    const verifyError = verified ? '' : verifyErrors.join('; ')

    return {
      ok: true,
      id,
      baseURL: base,
      keyEnv,
      keyStored: Boolean(stored),
      models: models.length,
      total: all.length,
      dropped: all.length - chat.length,
      keptFields: kept,
      verified,
      verifyError,
    }
  }

  /**
   * Write this model into `llm-pi-ai` so it appears in DSH's model picker.
   *
   * The plugin's config editor may edit any uniquely addressed entry under the
   * profile's root Include, not only its own row, so the endpoint is registered
   * without the user touching a config file.
   *
   * @returns {Promise<{ok: boolean, error?: string}>}
   */
  const registerProvider = async (model, port, launch) => {
    const editor = ctx.get('configEditor')
    if (!editor) return { ok: false, error: '这个 profile 没有配置编辑器，无法自动注册' }

    const target = editor.entries().find((entry) => entry.options?.id === 'llm-pi-ai')
    if (!target) return { ok: false, error: '找不到 llm-pi-ai 配置行，无法自动注册' }

    // Provider ids follow the record grammar: lowercase, hyphen-separated.
    const providerId = `local-${model.id.replace(/_/g, '-')}`

    await editor.edit(target, (current) => {
      const providers = { ...(current?.providers ?? {}) }
      // Repair a row that an earlier round-trip damaged: YAML 1.1 reads a bare
      // `off` key as boolean false, and a false key inside reasoningEfforts
      // makes the adapter reject every provider in this row. Also fill in the
      // thinking format older builds did not write, so the effort actually
      // reaches the model instead of being decoration.
      for (const [key, value] of Object.entries(providers)) {
        const efforts = value?.models?.[0]?.reasoningEfforts
        if (efforts) {
          const cleaned = {}
          for (const [effort, spelling] of Object.entries(efforts)) {
            if (effort === 'false' || effort === 'true') continue
            cleaned[effort] = spelling
          }
          providers[key] = {
            ...value,
            models: value.models.map((entry, index) =>
              index === 0 ? { ...entry, reasoningEfforts: cleaned } : entry),
          }
        }
      }
      providers[providerId] = {
        // One group for every locally hosted model keeps them together in the
        // menu instead of scattering a heading per file.
        displayName: '本地模型',
        api: 'openai-completions',
        baseURL: `http://127.0.0.1:${port}/v1`,
        // pi-ai's OpenAI-compatible path refuses a keyless route, and
        // llama-server ignores the header, so a placeholder satisfies it.
        headers: { Authorization: 'Bearer local' },
        compat: {
          supportsDeveloperRole: false,
          maxTokensField: 'max_tokens',
          // The model's chat template raises on any effort it does not know,
          // so the value has to travel as a template variable rather than as a
          // plain OpenAI field. `chat-template` does exactly that, and
          // `thinking.effort` resolves to the mapped wire value below.
          thinkingFormat: 'chat-template',
          chatTemplateKwargs: {
            reasoning_effort: { $var: 'thinking.effort' },
          },
        },
        models: [{
          id: model.id,
          // The readable file-derived name, not the raw filename: the menu entry
          // sits beside the group heading, so it should still say which model
          // this is once more than one is installed.
          name: displayNameOf(model.name),
          contextWindow: launch.contextSize,
          maxTokens: Math.min(8192, launch.contextSize),
          input: launch.mmproj ? ['text', 'image'] : ['text'],
          // Level names are pi-ai's, wire values are the template's. This
          // template accepts only xhigh/medium/low and raises otherwise, so
          // `high` maps to `xhigh` instead of being sent verbatim — sending
          // "high" returns HTTP 500 from llama-server.
          //
          // There is deliberately no `off` level. pi-ai resolves the
          // `thinking.enabled` template variable as `!!reasoningEffort`, and
          // the string "off" is truthy, so an Off selection would explicitly
          // switch thinking *on*; measured, it produced 305 tokens against 122
          // for the default. Thinking is turned off by the server flag instead
          // (see `buildArgv`), which is the only mechanism that actually works.
          //
          // Declared unconditionally, even while thinking is off. Withdrawing it
          // would hide the host's 推理等级 row, but that means rewriting this
          // config on every toggle, and the rewrite forces a client rebuild:
          // the open popover remounts, the outside-click handler sees a stale
          // node, and the menu closes under the user's cursor. A visible-but-
          // inert row is the cheaper trade.
          reasoningEfforts: { low: 'low', medium: 'medium', high: 'xhigh' },
        }],
      }
      return { ...current, providers }
    })

    return { ok: true, providerId }
  }

  /** Drop a previously registered provider. */
  const unregisterProvider = async (model) => {
    const editor = ctx.get('configEditor')
    if (!editor) return { ok: false }
    const target = editor.entries().find((entry) => entry.options?.id === 'llm-pi-ai')
    if (!target) return { ok: false }

    const providerId = `local-${model.id.replace(/_/g, '-')}`
    await editor.edit(target, (current) => {
      if (!current?.providers?.[providerId]) return current
      const providers = { ...current.providers }
      delete providers[providerId]
      return { ...current, providers }
    })
    return { ok: true }
  }

  /**
   * Recommend launch parameters from what the file actually declares.
   *
   * The rule that matters: every layer must fit on the GPU. Measured on this
   * machine, leaving 4 of 64 layers on CPU halves throughput, so "most layers
   * on GPU" is not a useful compromise — either all of them fit or the context
   * and KV type give way first.
   */
  const recommend = (info, hardware) => {
    const warnings = []
    const availableBytes =
      (hardware.vramMiB - hardware.reserveMiB) * 1024 * 1024

    // A companion projector shares the same budget.
    const weightsBytes = info.sizeBytes + (hardware.extraBytes ?? 0)
    const nativeCtx = info.contextTrain ?? 4096

    if (!info.kvLayerCount || !info.kvHeadCount || !info.keyLength) {
      // Without the attention fields there is no honest estimate to give.
      return {
        contextSize: null, kvType: null, gpuLayers: null,
        estimatedVramBytes: null, fitsEntirely: null,
        warnings: [...warnings, '这个模型缺少注意力相关的元数据，无法估算参数，请手动指定。'],
      }
    }

    // Standard context tiers, coarse enough to stay readable and covering the
    // whole range consumer cards reach. Anything else goes through a custom
    // value, so the list does not have to enumerate every number.
    const TIERS = [
      4096, 8192, 16384, 32768, 65536,
      131072, 262144, 524288, 1048576,
    ]

    /**
     * Largest tier that fits, or null.
     *
     * `headroomMiB` is what must stay free after the KV allocation. Measured on
     * this machine: a configuration that leaves under ~300 MiB free still
     * starts, but decode collapses from 33 to 13 tok/s — the compute buffers
     * end up spilling. So the estimate has to reserve that margin, not just
     * check that the arithmetic fits.
     */
    const fitTier = (info, kvType, availableBytes) => {
      const perToken = kvBytesPerToken(info, kvType)
      if (!perToken) return null
      const budget = availableBytes - weightsBytes
      if (budget <= 0) return null
      const maxTokens = Math.floor(budget / perToken)
      const usable = TIERS.filter((tier) => tier <= maxTokens && tier <= nativeCtx)
      if (usable.length === 0) return null
      return { kvType, perToken, contextSize: usable[usable.length - 1], maxTokens }
    }

    // q4_0 first: on this hardware it reaches a larger context with *more*
    // VRAM headroom than q8_0 at a smaller one, at the same decode speed.
    // q8_0 stays as the fallback when even a minimal q4_0 context would not fit.
    const ladder = ['q4_0', 'q8_0']
    let chosen = null
    for (const kvType of ladder) {
      const candidate = fitTier(info, kvType, availableBytes)
      if (candidate && candidate.contextSize >= 8192) {
        chosen = candidate
        break
      }
    }

    if (!chosen) {
      const shortfallGb = ((weightsBytes + 2 * 1024 ** 3 - availableBytes) / 1024 ** 3).toFixed(1)
      return {
        contextSize: null, kvType: null, gpuLayers: null,
        estimatedVramBytes: null, fitsEntirely: false, tiers: [],
        warnings: [
          `权重本身约 ${(weightsBytes / 1024 ** 3).toFixed(1)} GB，可用显存约 ${(availableBytes / 1024 ** 3).toFixed(1)} GB，放不下全部层。`,
          `按实测，部分层留在 CPU 会把速度砍到 1/8 以下。建议换更小的模型，或预留约 ${shortfallGb} GB。`,
        ],
      }
    }

    const kvBytes = chosen.perToken * chosen.contextSize
    const estimatedVramBytes = weightsBytes + kvBytes
    const tierList = TIERS.filter((t) => t <= chosen.contextSize && t <= nativeCtx)

    if (chosen.kvType === 'q4_0') {
      warnings.push('KV 用 q4_0：实测在本机比 q8_0 能开出更大上下文，显存余量也更足，解码速度相当。')
    }
    if (chosen.contextSize < nativeCtx) {
      warnings.push(`上下文受显存限制最多 ${chosen.contextSize}，低于模型原生上限 ${nativeCtx}。`)
    }

    return {
      contextSize: chosen.contextSize,
      kvType: chosen.kvType,
      gpuLayers: info.layerCount,
      estimatedVramBytes,
      fitsEntirely: true,
      tiers: tierList,
      // Budget facts the UI needs to offer a custom value honestly.
      maxContext: Math.min(chosen.maxTokens, nativeCtx),
      nativeContext: nativeCtx,
      kvBytesPerToken: Math.round(chosen.perToken),
      warnings,
    }
  }

  /**
   * Check a hand-entered context size against the same budget.
   *
   * A custom value is allowed to exceed the recommendation — the user may be
   * trading speed for length on purpose — but it must not silently exceed what
   * the model was trained for, and going past the VRAM budget is worth saying
   * out loud because it spills to shared memory instead of failing.
   */
  const checkCustomContext = (launch, size) => {
    const native = launch.nativeContext ?? null
    const max = launch.maxContext ?? null
    if (native && size > native) {
      return {
        ok: false,
        error: `超过模型原生上限 ${Math.round(native / 1024)}K`,
      }
    }
    if (max && size > max) {
      return {
        ok: true,
        warning: `超过显存预算（约 ${Math.round(max / 1024)}K），多出的部分会溢出到共享内存，速度会明显下降。`,
      }
    }
    return { ok: true }
  }

  /**
   * List one directory for the in-app file browser.
   *
   * Rendered entirely from the Host so the browser works on every platform:
   * the Electron `dialog` module is not reachable from a plugin here, and the
   * shipped directory pickers only choose directories, not files.
   */
  const browse = async (requested) => {
    // No path: the root listing, i.e. drives on Windows.
    if (typeof requested !== 'string' || requested === '') {
      const roots = process.platform === 'win32'
        ? (await listDrives()).map((p) => ({ name: p, path: p, kind: 'dir' }))
        : [{ name: '/', path: '/', kind: 'dir' }]
      return {
        ok: true,
        path: '',
        parent: null,
        home: homedir(),
        entries: roots,
      }
    }

    let info
    try {
      info = await stat(requested)
    } catch (error) {
      return { ok: false, error: `打不开这个位置：${error.code ?? error.message}` }
    }
    if (!info.isDirectory()) {
      return { ok: false, error: '这不是一个文件夹' }
    }

    let names
    try {
      names = await readdir(requested, { withFileTypes: true })
    } catch (error) {
      return { ok: false, error: `无法读取目录：${error.code ?? error.message}` }
    }

    const dirs = []
    const files = []
    for (const entry of names) {
      // Dot-prefixed entries stay hidden; this browser is for picking models.
      if (entry.name.startsWith('.')) continue
      const full = join(requested, entry.name)
      if (entry.isDirectory()) {
        dirs.push({ name: entry.name, path: full, kind: 'dir' })
      } else if (entry.isFile() && isModelFile(entry.name)) {
        let size = 0
        try {
          size = (await stat(full)).size
        } catch {
          /* unreadable file still lists */
        }
        files.push({ name: entry.name, path: full, kind: 'file', size })
      }
    }

    dirs.sort((a, b) => a.name.localeCompare(b.name))
    files.sort((a, b) => a.name.localeCompare(b.name))

    const parent = dirname(requested)
    return {
      ok: true,
      path: requested,
      // A drive root has no parent above it.
      parent: parent === requested ? null : parent,
      home: homedir(),
      entries: [...dirs, ...files],
    }
  }

  /** Route table: one POST endpoint, dispatched by `op`. */
  const handle = async (req, res) => {
    if (!allowOwnerRequest(req)) {
      sendJson(res, 403, { ok: false, error: 'cross-origin request rejected' })
      return
    }
    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'POST only' })
      return
    }

    let request
    try {
      const raw = await readBody(req)
      request = raw.trim() ? JSON.parse(raw) : {}
    } catch (error) {
      sendJson(res, 400, { ok: false, error: `bad request: ${error.message}` })
      return
    }

    try {
      sendJson(res, 200, await dispatch(request))
    } catch (error) {
      sendJson(res, 500, { ok: false, error: String(error?.message ?? error) })
    }
  }

  const dispatch = async ({ op, ...args }) => {
    switch (op) {
      // ---- downloadable catalog (mirror-first) ----
      case 'catalog':
        return catalogView()

      case 'download':
        if (typeof args.alias !== 'string' || !args.alias) {
          return { ok: false, error: 'alias required' }
        }
        return downloadModel(args.alias, Number(args.mirror) || 0)

      case 'connect':
        return connectProvider(args)

      case 'installRuntime':
        return installRuntime(args)

      case 'hfSearch':
        return hfSearch(args)

      case 'hfFiles':
        return hfFiles(args)

      case 'downloadFile':
        if (typeof args.repo !== 'string' || typeof args.file !== 'string') {
          return { ok: false, error: 'repo and file required' }
        }
        return downloadEntry({
          alias: `${args.repo}/${args.file}`,
          repo: args.repo,
          file: args.file,
          bytes: Number(args.bytes) || 0,
          mirror: Number(args.mirror) || 0,
        })

      case 'downloadCancel': {
        const job = downloads.get(args.alias)
        if (!job || job.state !== 'running') return { ok: true, idle: true }
        job.state = 'cancelled'
        job.error = '已取消'
        job.controller.abort()
        return { ok: true }
      }

      // ---- model list ----
      case 'list': {
        const state = load()
        // Records written before GGUF parsing existed carry no metadata; fill
        // them in on first read so the card never shows a permanent `[—]`.
        let changed = false
        for (const model of state.models) {
          if (model.architecture) continue
          if (!existsSync(model.path)) continue
          const info = await readGguf(model.path)
          if (info.error) continue
          model.architecture = info.architecture
          model.sizeBytes = info.sizeBytes
          model.contextTrain = info.contextTrain
          changed = true
        }
        if (changed) save(state)
        return { ok: true, models: state.models, currentId: state.currentId }
      }

      // ---- file browser ----
      case 'browse':
        return browse(args.path)

      // ---- inspect a chosen file, before adding ----
      case 'inspect': {
        if (typeof args.path !== 'string' || !args.path) {
          return { ok: false, error: 'path required' }
        }
        const info = await readGguf(args.path)
        if (info.error) return { ok: false, error: info.error }

        if (info.role === 'projector') {
          return {
            ok: false,
            error: '这是视觉投影器（mmproj），不是主模型。请选择主模型文件，投影器会被自动关联。',
          }
        }
        if (info.role === 'embedding') {
          return {
            ok: false,
            error: `这是嵌入模型（${info.architecture}），用于检索和向量化，不能用来聊天。`,
          }
        }

        const detected = await detectHardware()
        // The same override the launcher honours: a preview that ignored it
        // would recommend against what `start` actually does.
        const vramMiB = cfg.vramOverrideMiB > 0 ? cfg.vramOverrideMiB : detected?.vramMiB
        const hardware = {
          vramMiB,
          source: detected?.source ?? 'unknown',
          name: detected?.name ?? '',
          backend: detected?.backend ?? 'cpu',
          // Desktop compositing and other apps keep a slice; a flat reserve is
          // more honest than pretending the whole card is available.
          reserveMiB: vramMiB ? Math.min(RESERVE_MIB, Math.round(vramMiB * 0.2)) : 0,
        }

        const companions = await companionFiles(args.path, info)
        // The projector shares the same VRAM budget, so the preview must count
        // it: what the card promises has to be what `start` actually launches.
        const usableProjector = cfg.attachProjector
          ? companions.projector.find((p) => p.matches)
          : null
        const extraBytes = usableProjector ? usableProjector.sizeBytes : 0

        const budget = {
          vramMiB,
          reserveMiB: hardware.reserveMiB,
        }
        const plan = vramMiB
          ? recommend(info, { ...budget, extraBytes })
          : {
              contextSize: null, kvType: null, gpuLayers: null,
              estimatedVramBytes: null, fitsEntirely: null, tiers: [],
              warnings: ['探测不到可用的显存或内存预算，无法给出推荐参数；可在配置里用 vramOverrideMiB 手动指定。'],
            }

        // Only mention the projector when it actually costs something. Naming a
        // price that is not charged made the card read as self-contradictory:
        // it warned about losing context in the same breath as recommending the
        // full 64K tier.
        if (usableProjector) {
          const without = vramMiB ? recommend(info, { ...budget, extraBytes: 0 }) : null
          const costs = without && plan.contextSize !== null
            && without.contextSize !== null
            && without.contextSize > plan.contextSize
          plan.warnings.unshift(
            costs
              ? `已计入视觉投影器 ${usableProjector.name}：上下文因此从 ${without.contextSize.toLocaleString()} 降到 ${plan.contextSize.toLocaleString()}。不想损失可把 attachProjector 设为 false。`
              : `已计入视觉投影器 ${usableProjector.name}（${(usableProjector.sizeBytes / 1024 ** 2).toFixed(0)} MB），不影响可用的上下文档位。`,
          )
        } else if (companions.projector.length && !cfg.attachProjector) {
          plan.warnings.unshift(
            '同目录有视觉投影器，但 attachProjector 已关闭，按纯文本启动。',
          )
        }

        const state = load()
        return {
          ok: true,
          info,
          plan,
          companions,
          hardware,
          // Re-picking an installed file must not offer to add it twice.
          alreadyAdded: state.models.find((m) => m.path === args.path)?.id ?? null,
        }
      }

      // ---- register a model ----
      case 'add': {
        if (typeof args.path !== 'string' || !args.path) {
          return { ok: false, error: '请选择一个模型文件' }
        }
        if (!isModelFile(args.path)) {
          return {
            ok: false,
            error: `只接受 ${MODEL_EXTENSIONS.join(' / ')} 文件`,
          }
        }
        if (!existsSync(args.path)) {
          return { ok: false, error: '文件不存在，可能已被移动或删除' }
        }
        const state = load()
        if (state.models.some((m) => m.path === args.path)) {
          return { ok: false, error: '这个文件已经在列表里了' }
        }

        // Re-read rather than trusting the client: the record must stand on its
        // own, and a file can change between inspection and confirmation.
        const info = await readGguf(args.path)
        if (info.error) return { ok: false, error: info.error }
        if (info.role !== 'chat') {
          return {
            ok: false,
            error: info.role === 'projector'
              ? '这是视觉投影器，不是主模型'
              : '这是嵌入模型，不能用来聊天',
          }
        }

        // randomUUID, not a timestamp: two adds in the same millisecond used to
        // produce the same id, and the second silently overwrote the first.
        const id = `m_${randomUUID()}`
        // A dedicated port from the start: the registered endpoint must not move
        // when the model is stopped and started again.
        const taken = new Set(state.models.map((m) => m.port).filter(Boolean))
        const port = await findFreePort(cfg.portStart, taken)
        if (port === null) return { ok: false, error: '找不到可用端口' }

        const model = {
          id,
          path: args.path,
          name: basename(args.path),
          addedAt: Date.now(),
          port,
          architecture: info.architecture,
          sizeBytes: info.sizeBytes,
          contextTrain: info.contextTrain,
        }
        state.models.push(model)
        save(state)

        // Register immediately so the model shows up in the picker even before
        // it is running — the user picks it first, then starts it.
        const launch = await launchParams(model)
        if (launch) {
          model.launch = launch
          save(state)
          await noteProvider(model, await registerProvider(model, port, launch).catch(() => ({ ok: false })))
        }
        return { ok: true, id, port, canStart: Boolean(launch) }
      }

      // ---- remove a model ----
      case 'remove': {
        const state = load()
        const target = state.models.find((m) => m.id === args.id)

        // Never leave a process behind for a model that no longer exists.
        const entry = running.get(args.id)
        if (entry) {
          killTree(entry.proc.pid)
          running.delete(args.id)
        }
        if (target) await unregisterProvider(target).catch(() => ({ ok: false }))

        const before = state.models.length
        state.models = state.models.filter((m) => m.id !== args.id)
        if (state.currentId === args.id) state.currentId = null
        save(state)
        return { ok: true, removed: before - state.models.length }
      }

      // ---- turn vision (the projector) on or off ----
      case 'setProjector': {
        const state = load()
        const model = state.models.find((m) => m.id === args.id)
        if (!model) return { ok: false, error: '找不到这个模型' }
        const want = Boolean(args.enable)
        model.attachProjector = want
        // Recompute: the projector changes both the VRAM budget and the context
        // tiers the model can reach, so a stale launch would misreport both.
        const launch = await launchParams(model, true)
        if (!launch) return { ok: false, error: '重新计算启动参数失败' }
        if (want && !launch.mmprojAvailable) {
          model.attachProjector = false
          save(state)
          return { ok: false, error: '同目录没有找到维度匹配的视觉投影器' }
        }
        model.launch = launch
        save(state)
        if (running.has(model.id)) {
          return { ok: true, needsRestart: true, enabled: want }
        }
        await noteProvider(model, await registerProvider(model, model.port, launch).catch(() => ({ ok: false })))
        return { ok: true, needsRestart: false, enabled: want }
      }

      // ---- expose the model to the local network ----
      case 'setLan': {
        const state = load()
        const model = state.models.find((m) => m.id === args.id)
        if (!model) return { ok: false, error: '找不到这个模型' }
        const enable = Boolean(args.enable)

        // Generate the key rather than asking for one, the way a hosted API
        // hands you a token.
        //
        // `sk-` is only a naming convention (OpenAI popularized it, DeepSeek and
        // most self-hosted gateways follow), and llama-server compares the
        // header verbatim — so the prefix adds no security. It is there so the
        // value is recognisable as a key instead of looking like noise.
        // 24 random bytes give 32 base64url characters, far past guessing range.
        const mint = () => `sk-${randomBytes(24).toString('base64url')}`

        let generated = null
        if (args.regenerateKey) {
          generated = mint()
          model.apiKey = generated
        } else if (typeof args.apiKey === 'string' && args.apiKey.trim()) {
          model.apiKey = args.apiKey.trim()
        }

        // Exposing a keyless endpoint puts the GPU on offer to anyone on the
        // same network, so mint a key instead of refusing the switch.
        if (enable && !model.apiKey) {
          generated = mint()
          model.apiKey = generated
        }

        model.lanAccess = enable
        save(state)

        // The bind address is a launch flag; a running server keeps the old one.
        if (running.has(model.id)) {
          const port = model.port
          await stop(state, model.id)
          const restarted = await start(load(), model.id, { exactPort: port })
          return {
            ok: restarted.ok,
            restarted: true,
            lanAccess: enable,
            apiKey: model.apiKey ?? null,
            generated,
            error: restarted.ok ? undefined : restarted.error,
          }
        }
        return {
          ok: true,
          needsRestart: false,
          lanAccess: enable,
          apiKey: model.apiKey ?? null,
          generated,
        }
      }

      // ---- turn the model's thinking on or off ----
      case 'setThinking': {
        const state = load()
        const model = state.models.find((m) => m.id === args.id)
        if (!model) return { ok: false, error: '找不到这个模型' }
        const disable = Boolean(args.disable)
        model.disableThinking = disable
        model.launch = { ...(model.launch ?? {}), disableThinking: disable }
        save(state)

        // No re-registration here on purpose. Rewriting the provider config to
        // withdraw the 推理等级 row forced a client rebuild, which remounted the
        // open popover and made its outside-click handler close the menu.
        //
        // `--reasoning` is a launch flag, so a live process keeps the old
        // behaviour: reload it the same way the 启动 button would.
        if (running.has(model.id)) {
          const port = model.port
          await stop(state, model.id)
          // Reuse the same port: a reload that quietly moved to a new one could
          // leave two servers alive at once.
          const restarted = await start(load(), model.id, { exactPort: port })
          return {
            ok: restarted.ok,
            restarted: true,
            disableThinking: disable,
            error: restarted.ok ? undefined : restarted.error,
          }
        }
        return { ok: true, needsRestart: false, disableThinking: disable }
      }

      // ---- override the architecture label shown on the card ----
      //
      // `general.architecture` is an internal llama.cpp id (`qwen35`), not a
      // product name. The file cannot tell us the marketing version, so this
      // stays a user-set label rather than a guess.
      case 'setArchLabel': {
        const state = load()
        const model = state.models.find((m) => m.id === args.id)
        if (!model) return { ok: false, error: '找不到这个模型' }
        const label = typeof args.label === 'string' ? args.label.trim() : ''
        if (label) model.archLabel = label
        else delete model.archLabel
        save(state)
        return { ok: true, archLabel: model.archLabel ?? null }
      }

      // ---- change the context a model launches with ----
      case 'setContext': {
        const state = load()
        const model = state.models.find((m) => m.id === args.id)
        if (!model) return { ok: false, error: '找不到这个模型' }
        const size = Math.round(Number(args.contextSize))
        if (!Number.isFinite(size) || size < 512) {
          return { ok: false, error: '上下文至少要 512' }
        }
        const check = checkCustomContext(model.launch ?? {}, size)
        if (!check.ok) return { ok: false, error: check.error }

        // Restarting is the only way the new size takes effect, so store the
        // override on the record and let the next start rebuild its argv.
        model.contextSize = size
        model.launch = { ...(model.launch ?? {}), contextSize: size }
        save(state)
        if (running.has(model.id)) {
          return { ok: true, needsRestart: true, contextSize: size, warning: check.warning }
        }
        await noteProvider(model, await registerProvider(model, model.port, model.launch).catch(() => ({ ok: false })))
        return { ok: true, needsRestart: false, contextSize: size, warning: check.warning }
      }

      // ---- pick the active model ----
      case 'select': {
        const state = load()
        if (!state.models.some((m) => m.id === args.id)) {
          return { ok: false, error: 'unknown model' }
        }
        state.currentId = args.id
        save(state)
        return { ok: true }
      }

      // ---- diagnostics: what the Host actually registered ----
      case 'providers': {
        const llm = ctx.get('llm')
        if (!llm) return { ok: false, error: 'llm service unavailable' }
        let providers = []
        try {
          providers = llm.listProviders?.() ?? []
        } catch (error) {
          return { ok: false, error: String(error?.message ?? error) }
        }
        let models = []
        try {
          models = await llm.listModels?.() ?? []
        } catch (error) {
          models = [`error: ${error?.message ?? error}`]
        }
        return { ok: true, providers, models }
      }

      // ---- diagnostics: does 推理等级 actually reach the model ----
      case 'reasoningProbe': {
        const llm = ctx.get('llm')
        if (!llm) return { ok: false, error: 'llm service unavailable' }
        const state = load()
        const model = state.models.find((m) => m.id === args.id)
        if (!model) return { ok: false, error: '找不到这个模型' }
        const providerId = `local-${model.id.replace(/_/g, '-')}`
        const prompt = '9.11 和 9.9 哪个大？简短说明理由。'
        const efforts = [null, 'low', 'medium', 'high']
        const results = []

        for (const effort of efforts) {
          const started = Date.now()
          let textChars = 0
          let reasoningChars = 0
          let events = 0
          let error = null
          try {
            const options = {
              provider: providerId,
              model: model.id,
              messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
              maxTokens: 400,
            }
            if (effort) options.reasoningEffort = effort
            const stream = await llm.stream(options)
            for await (const event of stream) {
              events += 1
              // Harvest whatever text the adapter reports; the shape differs
              // between delta and final forms, so accept both.
              const walk = (value) => {
                if (!value || typeof value !== 'object') return
                for (const [key, inner] of Object.entries(value)) {
                  if (typeof inner === 'string') {
                    if (key === 'reasoning' || key === 'reasoningText' || key === 'thinking') {
                      reasoningChars += inner.length
                    } else if (key === 'text' || key === 'delta') {
                      textChars += inner.length
                    }
                  } else if (typeof inner === 'object') walk(inner)
                }
              }
              walk(event)
            }
          } catch (caught) {
            error = String(caught?.message ?? caught)
          }
          results.push({
            effort: effort ?? '(默认)',
            ms: Date.now() - started,
            events,
            textChars,
            reasoningChars,
            error,
          })
        }
        return { ok: true, results }
      }

      // ---- selling: customer keys and the proxy that enforces them ----
      // The address printed in the customer hand-out is not always the one the
      // socket listens on (TLS terminator in front), so keep it explicit.
      case 'salePublic': {
        const state = load()
        const raw = String(args.url ?? '').trim().replace(/\/+$/, '')
        if (raw && !/^https?:\/\/[^\s]+$/i.test(raw)) return { ok: false, error: '对外地址要以 http:// 或 https:// 开头' }
        state.salePublicUrl = raw
        save(state)
        return { ok: true, sale: saleState() }
      }

      case 'sale':
        return { ok: true, sale: saleState() }

      case 'saleEnable': {
        const want = Boolean(args.enable)
        const state = load()
        state.saleEnabled = want
        save(state)
        if (!want) {
          closeSaleServer()
          return { ok: true, sale: saleState() }
        }
        const started = await ensureSaleServer()
        if (!started.ok) return { ok: false, error: started.error, sale: saleState() }
        return { ok: true, sale: saleState() }
      }

      case 'saleKeyCreate': {
        const state = load()
        const made = saleKeyMake(state, args)
        save(state)
        // The plaintext key leaves exactly once: only its hash is stored.
        return { ok: true, key: made.raw, entry: saleView(made.entry), sale: saleState() }
      }
      // Replacing a leaked secret keeps the customer: same id, same balance,
      // same ledger. Only the hash moves, so nobody has to re-onboard.
      case 'saleKeyRotate': {
        const state = load()
        const entry = saleKeys(state).find((one) => one.id === args.id)
        if (!entry) return { ok: false, error: '找不到这个密钥' }
        const raw = saleKeyRotate(state, entry)
        save(state)
        return { ok: true, key: raw, entry: saleView(entry), sale: saleState() }
      }

      case 'saleKeyDelete':
      case 'saleKeyToggle': {
        const state = load()
        const keys = saleKeys(state)
        const index = keys.findIndex((k) => k.id === args.id)
        if (index < 0) return { ok: false, error: '找不到这个密钥' }
        if (op === 'saleKeyDelete') keys.splice(index, 1)
        else keys[index].disabled = Boolean(args.disabled)
        save(state)
        return { ok: true, sale: saleState() }
      }

      // Top up (or claw back, with a negative amount) a metered key.
      // Every movement leaves a row: at settlement time the question is always
      // "who paid what", and a bare balance cannot answer it.
      case 'saleKeyCredit': {
        const state = load()
        const entry = saleKeys(state).find((k) => k.id === args.id)
        if (!entry) return { ok: false, error: '找不到这个密钥' }
        const delta = Number(args.add)
        if (!Number.isFinite(delta) || delta === 0) return { ok: false, error: '充值金额必须是非零数字' }
        entry.credits = Number((Number(entry.credits ?? 0) + delta).toFixed(6))
        const topups = Array.isArray(state.saleTopups) ? state.saleTopups : []
        topups.push({
          at: new Date().toISOString(),
          keyId: entry.id,
          label: entry.label ?? '',
          credits: delta,
          balance: entry.credits,
          note: String(args.note ?? '').slice(0, 120),
        })
        // Keep the tail only: this is an audit trail, not a database.
        state.saleTopups = topups.slice(-500)
        save(state)
        return { ok: true, sale: saleState() }
      }

      // A statement a seller can paste into a chat: what the customer paid,
      // what they used, and what is left. The three numbers must add up.
      case 'saleStatement': {
        const state = load()
        const entry = saleKeys(state).find((k) => k.id === args.id)
        if (!entry) return { ok: false, error: '找不到这个密钥' }
        const built = saleStatementFor(state, entry)
        return { ok: true, ...built }
      }

      // The invoice trail: newest calls first, optionally one key only.
      case 'saleLedger': {
        const limit = Math.min(Math.max(Number(args.limit) || 50, 1), 500)
        const only = typeof args.id === 'string' ? args.id : ''
        const rows = saleLedgerRows().filter((item) => !only || item.keyId === only)
        return { ok: true, entries: rows.slice(-limit).reverse(), total: rows.length }
      }

      // One real call through the public door, then everything rolled back.
      case 'saleSmoke':
        return saleSmoke(args)

      // Live view: the last minute in one-second buckets, for the panel.
      case 'saleLive': {
        const inflight = [...saleInflight.values()].reduce((sum, one) => sum + Number(one ?? 0), 0)
        const series = saleLiveSeries(saleLive, Date.now(), Number(args.seconds) || 60)
        const peak = series.reduce((top, one) => Math.max(top, one.calls), 0)
        return { ok: true, series, peak, inflight }
      }

      // Seller's daily report: the panel's overview, answered from the ledger.
      case 'saleFollowUps': {
        const state = load()
        const keys = saleFollowUps({ keys: saleKeys(state), rows: saleLedgerRows() }).map((one) => ({
          ...one,
          kind: 'key',
          text: saleFollowUpText(one),
        }))
        // Unpaid orders first: that customer already wanted to buy.
        const orders = saleOrderNudges({ orders: state.saleOrders }).map((one) => ({
          ...one,
          text: saleOrderNudgeText(one),
        }))
        return { ok: true, list: [...orders, ...keys] }
      }
      // One paragraph the seller can paste into their own chat every morning.
      case 'saleBrief': {
        const state = load()
        return { ok: true, brief: saleBrief({ rows: saleLedgerRows(), keys: saleKeys(state), orders: state.saleOrders ?? [] }) }
      }

      case 'saleReport': {
        const rows = saleLedgerRows()
        const empty = { today: { calls: 0, credits: 0, tokens: 0 }, days: [], top: [], total: { calls: 0, credits: 0 } }
        if (!rows.length) return { ok: true, report: empty }
        const byDay = new Map()
        const byKey = new Map()
        const total = { calls: 0, credits: 0 }
        const pad = (n) => String(n).padStart(2, '0')
        const dayOf = (iso) => {
          const at = new Date(iso)
          if (Number.isNaN(at.getTime())) return 'unknown'
          return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`
        }
        for (const item of rows) {
          const credits = Number(item.credits ?? 0)
          const tokens = Number(item.promptTokens ?? 0) + Number(item.completionTokens ?? 0)
          const day = dayOf(item.at)
          const bucket = byDay.get(day) ?? { date: day, calls: 0, credits: 0, tokens: 0 }
          bucket.calls += 1
          bucket.credits = Number((bucket.credits + credits).toFixed(6))
          bucket.tokens += tokens
          byDay.set(day, bucket)
          const key = byKey.get(item.keyId ?? '?') ?? {
            keyId: item.keyId ?? '?',
            label: item.label || item.prefix || '未命名',
            prefix: item.prefix ?? '',
            calls: 0,
            credits: 0,
            // Per-day spend, so the panel can draw a trend instead of a total.
            days: new Map(),
          }
          key.calls += 1
          key.credits = Number((key.credits + credits).toFixed(6))
          key.days.set(day, Number(((key.days.get(day) ?? 0) + credits).toFixed(6)))
          byKey.set(key.keyId, key)
          total.calls += 1
          total.credits = Number((total.credits + credits).toFixed(6))
        }
        const todayKey = dayOf(new Date().toISOString())
        const todayBucket = byDay.get(todayKey) ?? { calls: 0, credits: 0, tokens: 0 }
        return {
          ok: true,
          report: {
            today: { calls: todayBucket.calls, credits: todayBucket.credits, tokens: todayBucket.tokens },
            days: [...byDay.values()].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 14),
            top: [...byKey.values()]
              .sort((a, b) => b.credits - a.credits)
              .slice(0, 5)
              .map(({ days, ...rest }) => ({
                ...rest,
                days: [...days.entries()].map(([date, credits]) => ({ date, credits })).sort((a, b) => (a.date < b.date ? -1 : 1)),
              })),
            total,
          },
        }
      }

      // Finance wants a file, not a screenshot: the ledger as CSV.
      case 'saleExport': {
        const columns = ['at', 'label', 'prefix', 'model', 'promptTokens', 'completionTokens', 'credits', 'balance', 'stream']
        const quote = (value) => {
          const text = value == null ? '' : String(value)
          return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text
        }
        const rows = saleLedgerRows()
        const csv = [columns.join(','), ...rows.map((row) => columns.map((name) => quote(row[name])).join(','))].join('\n')
        return { ok: true, rows: rows.length, csv, filename: `sale-ledger-${new Date().toISOString().slice(0, 10)}.csv` }
      }

      // One file a seller can drop on a USB stick: keys, balances, top-ups and
      // the ledger. Losing saleState is losing money, and a JSON dump is the
      // only backup that does not need this plugin to restore.
      case 'saleBackup': {
        const state = load()
        const payload = {
          object: 'dsh-local-models-backup',
          version: 1,
          exportedAt: new Date().toISOString(),
          // Credentials are stored as sha256 hashes, never as the key itself:
          // a backup can restore access but cannot leak a working key.
          keys: saleKeys(state).map((key) => ({
            id: key.id,
            label: key.label ?? '',
            prefix: key.prefix ?? '',
            hash: key.hash,
            disabled: Boolean(key.disabled),
            requests: key.requests ?? 0,
            promptTokens: key.promptTokens ?? 0,
            completionTokens: key.completionTokens ?? 0,
            credits: key.credits ?? null,
            rpm: key.rpm ?? 0,
            models: key.models ?? [],
            quota: key.quota ?? null,
            spent: key.spent ?? 0,
            dailyQuota: key.dailyQuota ?? null,
            dailySpent: key.dailySpent ?? 0,
            dailyDay: key.dailyDay ?? '',
            inputPerM: key.inputPerM ?? null,
            outputPerM: key.outputPerM ?? null,
            createdAt: key.createdAt ?? '',
            lastUsedAt: key.lastUsedAt ?? '',
          })),
          topups: Array.isArray(state.saleTopups) ? state.saleTopups : [],
          pricing: salePrice(state),
          trial: trialCfg(state),
          ledger: saleLedgerRows(),
        }
        const json = JSON.stringify(payload, null, 2)
        return {
          ok: true,
          json,
          filename: `dsh-local-models-backup-${new Date().toISOString().slice(0, 10)}.json`,
          keys: payload.keys.length,
          ledger: payload.ledger.length,
          bytes: Buffer.byteLength(json),
        }
      }

      // The other half of the backup: a seller who lost the store — a reinstall,
      // a wiped ~/.dsh, or the startup bug above — needs the keys back, not a
      // file they can only look at. Models and the ledger are untouched.
      case 'saleRestore': {
        let parsed
        try {
          parsed = JSON.parse(String(args.json ?? ''))
        } catch {
          return { ok: false, error: '不是合法的 JSON' }
        }
        if (!parsed || typeof parsed !== 'object') return { ok: false, error: '备份内容必须是一个对象' }
        if (!Array.isArray(parsed.keys)) return { ok: false, error: '备份里没有 keys 数组' }
        if (parsed.keys.length > 5000) return { ok: false, error: '密钥太多（超过 5000 把），这不像是本插件导出的备份' }
        const state = load()
        const merged = mergeRestoredKeys(saleKeys(state), parsed.keys)
        state.saleKeys = merged.keys
        // Top-ups are append-only history: same row twice means the same payment.
        const rows = Array.isArray(state.saleTopups) ? state.saleTopups : []
        const seen = new Set(rows.map((row) => `${row.at}|${row.keyId}|${row.credits}|${row.balance}`))
        let topups = 0
        for (const row of Array.isArray(parsed.topups) ? parsed.topups : []) {
          if (!row || typeof row !== 'object') continue
          const id = `${row.at}|${row.keyId}|${row.credits}|${row.balance}`
          if (seen.has(id)) continue
          seen.add(id)
          rows.push(row)
          topups += 1
        }
        state.saleTopups = rows.slice(-500)
        let pricing = false
        const input = Number(parsed.pricing?.input)
        const output = Number(parsed.pricing?.output)
        if (Number.isFinite(input) && Number.isFinite(output) && input >= 0 && output >= 0) {
          state.salePricing = { input, output }
          pricing = true
        }
        let trial = false
        if (parsed.trial && typeof parsed.trial === 'object') {
          // The issued-trial list stays: restoring a config must not hand out
          // another free key to someone who already took one.
          state.saleTrial = {
            ...(state.saleTrial ?? {}),
            enabled: Boolean(parsed.trial.enabled),
            credits: Number(parsed.trial.credits ?? 0.5),
            dailyQuota: Number(parsed.trial.dailyQuota ?? 0.1),
            rpm: Number(parsed.trial.rpm ?? 5),
            perIpMs: Number(parsed.trial.perIpMs ?? 86400000),
          }
          trial = true
        }
        save(state)
        return {
          ok: true,
          added: merged.added,
          keys: merged.keys.length,
          topups,
          pricing,
          trial,
          sale: saleState(),
        }
      }
      // Billing-period rollover: the spend counter restarts, the balance does not.
      // Rent a key for N days (0 = make it permanent again). This is the
      // monthly-card flow: the balance is untouched, only the deadline moves.
      case 'saleKeyExpire': {
        const state = load()
        const entry = saleKeys(state).find((k) => k.id === args.id)
        if (!entry) return { ok: false, error: '找不到这个密钥' }
        const days = Number(args.days)
        if (!Number.isFinite(days) || days < 0) return { ok: false, error: '天数必须是不小于 0 的数字（0 = 永久）' }
        if (days === 0) delete entry.expiresAt
        else entry.expiresAt = Date.now() + days * 86400000
        save(state)
        return { ok: true, expiresAt: entry.expiresAt ?? null, sale: saleState() }
      }

      case 'saleKeyReset': {
        const state = load()
        const entry = saleKeys(state).find((k) => k.id === args.id)
        if (!entry) return { ok: false, error: '找不到这个密钥' }
        entry.spent = 0
        entry.dailySpent = 0
        entry.dailyDay = saleDayKey()
        save(state)
        return { ok: true, sale: saleState() }
      }

      // Trial offer: turn it on, price it, or forget who already took one.
      case 'saleTrialSet': {
        const state = load()
        const saved = state.saleTrial && typeof state.saleTrial === 'object' ? { ...state.saleTrial } : {}
        const num = (value) => (value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value))
        if ('enabled' in args) saved.enabled = Boolean(args.enabled)
        if ('credits' in args) saved.credits = Math.max(0, num(args.credits) ?? 0)
        if ('dailyQuota' in args) saved.dailyQuota = Math.max(0, num(args.dailyQuota) ?? 0)
        if ('rpm' in args) saved.rpm = Math.max(0, Math.floor(num(args.rpm) ?? 0))
        if ('days' in args) saved.days = Math.max(1, Math.floor(num(args.days) ?? 7))
        state.saleTrial = saved
        save(state)
        return { ok: true, trial: trialCfg(state), sale: saleState() }
      }
      // Purchases: the seller confirms money by hand, then the key exists.
      case 'saleBuySet': {
        const state = load()
        const buy = state.saleBuy && typeof state.saleBuy === 'object' ? state.saleBuy : {}
        if (args.enabled != null) buy.enabled = Boolean(args.enabled)
        if (typeof args.note === 'string') {
          if (args.note.length > 500) return { ok: false, error: '付款说明不要超过 500 字' }
          buy.note = args.note
        }
        if (args.plans != null) {
          const raw = typeof args.plans === 'string'
            ? args.plans.split(/[,\n]/).map((piece) => {
              const [credits, yuan] = piece.split(':').map((one) => Number(String(one).trim()))
              return { credits, yuan }
            })
            : args.plans
          const plans = salePlanList(raw)
          if (!plans.length) return { ok: false, error: '套餐写成「积分:元」，例如 10:1' }
          buy.plans = plans
        }
        state.saleBuy = buy
        save(state)
        return { ok: true, sale: saleState() }
      }
      case 'saleOrders': {
        const state = load()
        // Show the truth: an order past its deadline is expired even if no
        // customer has touched the buy page since.
        if (expireOrders(state)) save(state)
        const orders = Array.isArray(state.saleOrders) ? state.saleOrders : []
        // Newest first: the seller is looking for the one that just came in.
        const list = orders.slice(-60).reverse().map((one) => ({
          id: one.id,
          emailHint: one.emailHint ?? '',
          credits: one.credits,
          yuan: one.yuan,
          status: one.status,
          at: one.at,
          // How long the customer has been waiting, so the seller can triage by
          // age instead of scrolling to remember which one came first.
          hours: one.at ? Math.max(0, Math.floor((Date.now() - Number(one.at)) / 3600000)) : null,
          paidAt: one.paidAt ?? null,
          expiredAt: one.expiredAt ?? null,
          keyId: one.keyId ?? null,
          keyWaiting: Boolean(one.keyPlain),
        }))
        return { ok: true, orders: list, sale: saleState() }
      }
      case 'saleOrderConfirm': {
        const state = load()
        const orders = Array.isArray(state.saleOrders) ? state.saleOrders : []
        const order = orders.find((one) => one.id === String(args.id ?? '').trim().toUpperCase())
        if (!order) return { ok: false, error: '找不到这个订单' }
        if (order.status === 'paid') return { ok: false, error: '这个订单已经确认过了' }
        if (order.status === 'cancelled') return { ok: false, error: '这个订单已经取消了' }
        const made = saleKeyMake(state, { label: '购买 ' + (order.emailHint || order.id), credits: order.credits, models: [] })
        order.status = 'paid'
        order.paidAt = Date.now()
        order.keyId = made.entry.id
        // Held only until the customer reads it through /v1/buy.
        order.keyPlain = made.raw
        if (!Array.isArray(state.saleTopups)) state.saleTopups = []
        state.saleTopups.push({ at: Date.now(), keyId: made.entry.id, label: made.entry.label, credits: order.credits, balance: order.credits, note: '订单 ' + order.id + ' · ' + order.yuan + ' 元' })
        if (state.saleTopups.length > 500) state.saleTopups = state.saleTopups.slice(-500)
        save(state)
        return { ok: true, order: { id: order.id, status: order.status, credits: order.credits, yuan: order.yuan }, sale: saleState() }
      }
      case 'saleOrderCancel': {
        const state = load()
        const order = (Array.isArray(state.saleOrders) ? state.saleOrders : []).find((one) => one.id === String(args.id ?? '').trim().toUpperCase())
        if (!order) return { ok: false, error: '找不到这个订单' }
        if (order.status === 'paid') return { ok: false, error: '已付款的订单不能取消' }
        order.status = 'cancelled'
        save(state)
        return { ok: true, sale: saleState() }
      }
      case 'saleOrderKey': {
        const state = load()
        const order = (Array.isArray(state.saleOrders) ? state.saleOrders : []).find((one) => one.id === String(args.id ?? '').trim().toUpperCase())
        if (!order) return { ok: false, error: '找不到这个订单' }
        const key = saleOrderTake(order)
        if (!key) return { ok: false, error: '这把订单没有待显示的密钥（已经给过客户，或还没确认收款）' }
        save(state)
        return { ok: true, key, sale: saleState() }
      }
      case 'saleTrialReset': {
        const state = load()
        state.saleTrials = []
        save(state)
        return { ok: true, sale: saleState() }
      }

      // Set or clear the caps without reissuing the key: pass null to remove.
      case 'saleKeyQuota': {
        const state = load()
        const entry = saleKeys(state).find((k) => k.id === args.id)
        if (!entry) return { ok: false, error: '找不到这个密钥' }
        const cap = (value) => {
          if (value == null || value === '') return null
          const n = Number(value)
          return Number.isFinite(n) && n > 0 ? n : null
        }
        if ('quota' in args) entry.quota = cap(args.quota)
        if ('dailyQuota' in args) {
          entry.dailyQuota = cap(args.dailyQuota)
          entry.dailySpent = 0
          entry.dailyDay = saleDayKey()
        }
        save(state)
        return { ok: true, sale: saleState() }
      }

      // Load a stopped model on demand for a paying call.
      // The shop-wide ceiling: how many calls may be in flight at once.
      // Which websites may call the shop straight from a browser.
      case 'saleCorsSet': {
        const state = load()
        const list = (Array.isArray(args.origins) ? args.origins : String(args.origins ?? '').split(','))
          .map((one) => String(one ?? '').trim())
          .filter(Boolean)
        for (const one of list) {
          const ok = one === '*' || /^https?:\/\/[^\s/]+$/i.test(one) || /^\*\.[a-z0-9][a-z0-9.-]*$/i.test(one)
          if (!ok) return { ok: false, error: '跨域来源要写成 https://example.com、*.example.com 或 *：' + one }
        }
        state.saleCors = list.join(',')
        save(state)
        return { ok: true, sale: saleState() }
      }
      case 'saleQueueSet': {
        const state = load()
        const next = Number(args.max)
        if (!Number.isInteger(next) || next < 0 || next > 64) return { ok: false, error: '同时在途上限要是 0 到 64 的整数（0 = 不限）' }
        state.saleMaxInflight = next
        save(state)
        return { ok: true, sale: saleState() }
      }
      case 'saleAutoStartSet': {
        const state = load()
        state.saleAutoStart = Boolean(args.enabled)
        save(state)
        return { ok: true, sale: saleState() }
      }
      // Handing the card to whoever asks next is convenient and dangerous: the
      // seller chooses how long a model must sit unused before it may be swapped.
      case 'saleSwapSet': {
        const state = load()
        const raw = args.idleMs === '' || args.idleMs === undefined ? 0 : Number(args.idleMs)
        if (!Number.isFinite(raw) || raw < 0 || raw > 86400000) return { ok: false, error: '空闲切换阈值要是 0 到 86400000 毫秒（0 = 永不切换）' }
        state.saleSwapIdleMs = Math.round(raw)
        save(state)
        return { ok: true, sale: saleState() }
      }
      // Keeping the shop up is a seller setting, so it lives next to the
      // selling switches even though the restart itself is generic.
      case 'autoRestartSet': {
        const state = load()
        state.autoRestart = Boolean(args.enabled)
        if (!state.autoRestart) delete state.lastRestart
        delete state.restartStopped
        save(state)
        return { ok: true, autoRestart: state.autoRestart }
      }

      // The sentence customers see when their balance hits zero.
      case 'saleTopupSet': {
        const state = load()
        const note = String(args.note ?? '').trim()
        if (note.length > 500) return { ok: false, error: '充值说明不要超过 500 字' }
        state.saleTopupNote = note
        save(state)
        return { ok: true, sale: saleState() }
      }

      // Global price for keys that carry no override.
      case 'salePricing': {
        const state = load()
        const input = Number(args.input)
        const output = Number(args.output)
        if (!Number.isFinite(input) || !Number.isFinite(output) || input < 0 || output < 0) {
          return { ok: false, error: '价格必须是两个不小于 0 的数字（积分/百万 token）' }
        }
        state.salePricing = { input, output }
        save(state)
        return { ok: true, sale: saleState() }
      }


      case 'saleNotifySet': {
        const state = load()
        const url = String(args.url ?? '').trim()
        if (url && !/^https?:\/\/[^\s]+$/i.test(url)) return { ok: false, error: '通知地址要以 http:// 或 https:// 开头' }
        const format = String(args.format ?? 'json') === 'text' ? 'text' : 'json'
        state.saleNotifyUrl = url
        state.saleNotifyFormat = format
        save(state)
        let sample = null
        if (args.test && url) {
          sample = await notifyOrder(state, {
            id: 'TEST-0000',
            credits: 10,
            yuan: 1,
            emailHint: 'you***@example.com',
            at: Date.now(),
          })
        }
        return { ok: true, notify: { ...saleNotifyConf(load()), last: load().saleNotifyLast ?? null }, sample }
      }

      case 'saleDigestSet': {
        const state = load()
        const at = String(args.at ?? '').trim()
        if (at && !/^\d{1,2}:\d{2}$/.test(at)) return { ok: false, error: '时间要写成 HH:MM，例如 09:30' }
        if (at) {
          const [hour, minute] = at.split(':').map(Number)
          if (!(hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59)) return { ok: false, error: '时间要写成 HH:MM，例如 09:30' }
          state.saleDigestAt = at.padStart(5, '0')
        } else {
          state.saleDigestAt = ''
        }
        save(state)
        const sent = args.test ? await sendDigest(load(), { force: true }) : null
        return { ok: true, digest: saleDigestConf(load()), sent }
      }

      case 'saleDigestNow': {
        const sent = await sendDigest(load(), { force: true })
        return { ok: true, sent, digest: saleDigestConf(load()) }
      }
      // ---- start / stop / status ----
      case 'status': {
        pruneRunning()
        const snapshot = runningSnapshot()
        const state = load()
        const hardware = await detectHardware()
        const resolvedExe = resolveServerExe(cfg, storeDir)
        // Addresses another machine could reach, for the card to print once LAN
        // access is on. Loopback and link-local entries are not useful there.
        const lanAddresses = []
        for (const list of Object.values(networkInterfaces())) {
          for (const item of list ?? []) {
            if (item.family !== 'IPv4' || item.internal) continue
            if (item.address.startsWith('169.254.')) continue
            lanAddresses.push(item.address)
          }
        }
        return {
          ok: true,
          running: snapshot,
          // A model whose recorded port answers but has no live handle belongs
          // to a previous session; report it rather than pretending it is ours.
          stale: state.models
            .filter((m) => m.runtime && !running.has(m.id))
            .map((m) => ({ id: m.id, pid: m.runtime.pid, port: m.runtime.port })),
          // The resolved path, not the configured one: the panel decides whether
          // a model can be started from this, and an empty serverExe is a valid
          // configuration when the binary sits on PATH.
          serverExe: resolvedExe ?? '',
          serverExeFound: Boolean(resolvedExe),
          // Progress of the last in-panel runtime install, so the button can
          // show bytes and stage without a second request.
          runtime: runtimeJob
            ? {
                state: runtimeJob.state,
                stage: runtimeJob.stage,
                file: runtimeJob.file,
                url: runtimeJob.url,
                backend: runtimeJob.backend,
                received: runtimeJob.received,
                total: runtimeJob.total,
                error: runtimeJob.error,
                version: runtimeJob.version,
                path: runtimeJob.path,
              }
            : null,
          llamaBuild: String(cfg.llamaBuild || RUNTIME_BUILD),
          // Whether this profile can take a provider at all, and why not. A
          // host that renames `llm-pi-ai` would otherwise fail silently.
          provider: providerHost(),
          // Per-model registration failures, so the card can explain itself.
          providerIssues: Object.fromEntries(providerIssues),
          // Selling state: whether the proxy is listening, the URLs a customer
          // can be handed, and the key list without any secret material.
          sale: saleState(),
          // Progress of the one-click trial, if one has ever run.
          quickstart: quickstartJob
            ? {
                state: quickstartJob.state,
                stage: quickstartJob.stage,
                alias: quickstartJob.alias,
                received: quickstartJob.received,
                total: quickstartJob.total,
                error: quickstartJob.error,
                modelId: quickstartJob.modelId,
                port: quickstartJob.port,
              }
            : null,
          hardware,
          // Why the last launch-parameter derivation failed, per model. Without
          // it the panel could only say "cannot start" and never why.
          launchFailures: Object.fromEntries(launchFailures),
          // A crashed model is brought back; the panel says when that happened
          // so a silent recovery is still visible to the seller.
          autoRestart: state.autoRestart !== false,
          autoRestartMax: Number(state.autoRestartMax ?? cfg.autoRestartMax ?? 3),
          lastRestart: state.lastRestart ?? null,
          restartStopped: state.restartStopped ?? null,
          // Prefill for the panel's relay tab, so the address lives in one place.
          relayUrl: cfg.relayUrl,
          lanAddresses,
          // Keys are shown once, on generation. The card needs to know whether
          // one exists, not what it is.
          apiKeys: Object.fromEntries(
            state.models.map((m) => [m.id, m.apiKey ? `…${m.apiKey.slice(-4)}` : null]),
          ),
        }
      }

      // ---- diagnostics: one request the user can paste into a bug report ----
      case 'diagnose': {
        pruneRunning()
        const state = load()
        const hardware = await detectHardware()
        const exe = resolveServerExe(cfg, storeDir)
        const liveIds = new Set([...running.keys()])
        const models = state.models.map((m) => ({
          id: m.id,
          name: m.name,
          path: m.path,
          port: m.port ?? null,
          running: liveIds.has(m.id),
          launch: m.launch ?? null,
          failure: launchFailures.get(m.id) ?? null,
          providerIssue: providerIssues.get(m.id) ?? null,
          projector: Boolean(m.mmproj),
          hasKey: Boolean(m.apiKey),
        }))
        const logs = {}
        for (const m of state.models) logs[m.id] = await tailLog(join(storeDir, `server-${m.id}.log`))
        const sale = saleState()
        const lines = [
          '# dsh-local-models 诊断报告',
          `时间：${new Date().toISOString()}`,
          `平台：${process.platform} ${process.arch} · Node ${process.version}`,
          `模型目录：${storeDir}`,
          `llama-server：${exe ?? '未找到（配置 serverExe / $LLAMA_SERVER / <模型目录>/bin / PATH）'}`,
          `硬件：${hardware.name || hardware.source} · 预算 ${Math.round((hardware.vramMiB || 0))} MiB · 后端 ${hardware.backend}`,
          `接入模型选择器：${providerHost().ok ? '正常' : providerHost().error}`,
          `售卖代理：${sale.enabled ? `已开启 ${sale.port}（密钥 ${sale.keys.length} 把）` : '未开启'}`,
          '',
          `## 模型（${models.length}）`,
        ]
        for (const m of models) {
          lines.push(`- ${m.name}${m.running ? ' · 运行中' : ' · 已停止'}${m.port ? ` · 端口 ${m.port}` : ''}`)
          lines.push(`  - 路径：${m.path}`)
          if (m.failure) lines.push(`  - 启动参数生成失败：${m.failure}`)
          if (m.providerIssue) lines.push(`  - 无法接入模型选择器：${m.providerIssue}`)
          if (m.launch) lines.push(`  - 参数：ctx ${m.launch.contextSize} · kv ${m.launch.kvType} · 层 ${m.launch.gpuLayers}${m.launch.disableThinking ? ' · 思考关闭' : ''}`)
        }
        const steps = diagnoseNextSteps({ platform: process.platform, serverExeFound: Boolean(exe), hardware, models, provider: providerHost() })
        lines.push('', '## 下一步', ...steps.map((step) => `- ${step}`))
        for (const m of models) {
          const tail = logs[m.id]
          if (!tail) continue
          lines.push('', `## 日志 ${m.name}`, '```', tail, '```')
        }
        return {
          ok: true,
          report: lines.join('\n'),
          models,
          hardware,
          serverExe: exe ?? '',
          storeDir,
          platform: process.platform,
          arch: process.arch,
          node: process.version,
          sale,
          logs,
          nextSteps: steps,
        }
      }

      // ---- one-click trial (runtime + smallest model + start) ----
      case 'quickstart':
        return quickstart(args)

      case 'start': {
        if (typeof args.id !== 'string') return { ok: false, error: 'id required' }
        return start(load(), args.id)
      }

      case 'stop': {
        if (typeof args.id !== 'string') return { ok: false, error: 'id required' }
        return stop(load(), args.id)
      }

      default:
        return { ok: false, error: `unknown op: ${String(op)}` }
    }
  }

  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'exact',
        path: '/local-models/api',
        handler: handle,
      }),
    'dsh-local-models: bridge',
  )

  // Selling survives a restart: the proxy comes back with the plugin.
  ctx.effect(() => {
    void (async () => {
      if (!load().saleEnabled) return
      await ensureSaleServer()
    })()
    return () => closeSaleServer()
  }, 'dsh-local-models: sale proxy')
  // A seller who never opens the window still wants the day's numbers, so the
  // digest rides the same webhook as new orders. A 60s tick is coarse on purpose:
  // the exact second does not matter, and `saleDigestDue` keeps it to one send a day.
  ctx.effect(() => {
    const timer = setInterval(() => {
      void sendDigest(load()).catch(() => {})
    }, 60000)
    if (typeof timer.unref === 'function') timer.unref()
    return () => clearInterval(timer)
  }, 'dsh-local-models: daily digest')

  // Reclaim anything a previous session left running, then own the cleanup of
  // whatever this session starts.
  ctx.effect(() => {
    void (async () => {
      const state = load()
      await reclaimOrphans(state).catch(() => {})

      // Keep the picker in sync with the store: a model that has no port or no
      // registration is invisible in the menu, which looks like the plugin lost
      // it. Repair both, then start the selected model if autoStart is on.
      let changed = false
      for (const model of state.models) {
        if (!model.port) {
          const taken = new Set(state.models.map((m) => m.port).filter(Boolean))
          const port = await findFreePort(cfg.portStart, taken)
          if (port === null) continue
          model.port = port
          changed = true
        }
        // A cached launch from an older build lacks the budget fields the
        // custom-context check needs, so treat it as stale and recompute.
        // `== null` covers both undefined and the null the planner emits when a
        // figure is unavailable.
        const stale = !model.launch || model.launch.nativeContext == null
        const launch = stale ? (await launchParams(model, true)) : model.launch
        if (!launch) continue
        if (stale) { model.launch = launch; changed = true }
        await noteProvider(model, await registerProvider(model, model.port, launch).catch(() => ({ ok: false })))
      }
      // Merge into the current file instead of writing this snapshot back:
      // the repairs took seconds, and sale keys created meanwhile would be lost.
      if (changed) save(mergeModelRepairs(load(), state))

      if (!cfg.autoStart) return
      const target = state.models.find((m) => m.id === state.currentId) ?? state.models[0]
      if (!target) return
      await start(load(), target.id).catch(() => {})
    })()
    return () => {
      for (const [, entry] of running) killTree(entry.proc.pid)
      running.clear()
    }
  }, 'dsh-local-models: process lifetime')

  ctx.logger?.info?.('local-models ready — POST /local-models/api')
}
