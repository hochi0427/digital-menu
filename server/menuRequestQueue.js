import { createGroqPacer, describeGroqLimit } from './groqRateLimits.js'

export const groqTokenLimit = 8000
const maxRetries = 3
const maxPending = 32
const resultLifetime = 30 * 60 * 1000
const maxHistory = 128

export function createMenuRequestQueue({ execute, now = Date.now, windowMs = 60_000, requestSpacingMs = 2000, retryBaseSeconds = 5 }) {
 const pacer = createGroqPacer(now)
 const jobs = new Map()
 const waiting = []
 const ledger = []
 let previousStart = -Infinity
 let running = false

 function delay(milliseconds, signal) {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
   function abort() {
    clearTimeout(timer)
    reject(signal.reason)
   }
   const timer = setTimeout(() => {
    signal.removeEventListener('abort', abort)
    resolve()
   }, milliseconds)
   signal.addEventListener('abort', abort, { once: true })
  })
 }

 function waitForBudget(cost) {
  const time = now()
  while (ledger.length && ledger[0].at + windowMs <= time) ledger.shift()
  let total = ledger.reduce((sum, entry) => sum + entry.tokens, 0)
  if (total + cost <= groqTokenLimit) return 0
  for (const entry of ledger) {
   total -= entry.tokens
   if (total + cost <= groqTokenLimit) return entry.at + windowMs - time
  }
  return windowMs
 }

 async function waitFor(job, milliseconds, reason) {
  job.status = 'waiting'
  job.reason = reason
  job.until = now() + milliseconds
  await delay(milliseconds, job.controller.signal)
 }

 async function processJob(job) {
  const signal = job.controller.signal
  let retries = 0
  while (!signal.aborted) {
   const cost = job.plan.estimatedTokens
   const provider = pacer.next(cost)
   const wait = Math.max(waitForBudget(cost), provider ? provider.retryAfter * 1000 : 0, previousStart + requestSpacingMs - now())
   if (wait > 0) {
    await waitFor(job, wait, provider?.quota ? `Waiting for Groq’s ${provider.quota} limit to reset.` : 'Waiting for the token budget to refill.')
    continue
   }
   signal.throwIfAborted()
   job.status = 'processing'
   job.retrying = false
   job.reason = ''
   job.until = null
   previousStart = now()
   const reservation = { at: previousStart, tokens: cost }
   ledger.push(reservation)
   try {
    job.menus = await execute(job.plan, signal, pacer.observe, usage => {
     if (Number.isSafeInteger(usage?.total_tokens) && usage.total_tokens >= 0) {
      reservation.tokens = usage.total_tokens
      reservation.at = now()
     }
    })
    signal.throwIfAborted()
    job.status = 'complete'
    return
   } catch (error) {
    signal.throwIfAborted()
    if (error.status !== 429) throw error
    const rate = describeGroqLimit(error, cost, now())
    ledger.splice(ledger.indexOf(reservation), 1)
    if (rate.requestTooLarge) {
     throw Object.assign(new Error('This request exceeds Groq’s token allowance.'), { code: 'request_token_budget' })
    }
    const cooldown = Math.max(rate.retryAfter ?? 0, retryBaseSeconds * 2 ** Math.min(retries, maxRetries))
    pacer.block({ ...rate, retryAfter: cooldown })
    if (retries++ >= maxRetries) {
     throw Object.assign(new Error('Groq’s rate limit persisted after three retries. Retry when the quota resets.'), { code: 'rate_retry_exhausted' })
    }
    job.retrying = true
    await waitFor(job, cooldown * 1000, rate.quota ? `Groq rate limit: ${rate.quota}. Retrying automatically.` : 'Groq rate limited this page. Retrying automatically.')
   }
  }
 }

 async function drain() {
  if (running) return
  running = true
  try {
   while (waiting.length) {
    const job = waiting.shift()
    try {
     if (!job.controller.signal.aborted) await processJob(job)
    } catch (error) {
     if (!job.controller.signal.aborted) {
      job.error = error
      job.status = 'failed'
     }
    } finally {
     if (job.controller.signal.aborted) job.status = 'cancelled'
     job.finishedAt = now()
     job.plan = null
    }
   }
  } finally { running = false }
 }

 function pruneHistory() {
  for (const [key, job] of jobs) {
   if (job.finishedAt != null && (now() - job.finishedAt > resultLifetime || jobs.size >= maxHistory)) jobs.delete(key)
  }
 }

 function enqueue(id, fingerprint, plan) {
  const existing = jobs.get(id)
  if (existing && (existing.finishedAt == null || now() - existing.finishedAt <= resultLifetime)) {
   if (existing.status === 'cancelled' && existing.fingerprint == null) return existing
   if (existing.fingerprint !== fingerprint) throw Object.assign(new Error('This request ID is already used for different content.'), { status: 409 })
   return existing
  }
  pruneHistory()
  if (waiting.length >= maxPending) throw Object.assign(new Error('The local queue is full. Try again shortly.'), { status: 503 })
  if (plan.estimatedTokens > groqTokenLimit) {
   throw Object.assign(new Error('This page section is too large for the 8,000-token budget.'), { status: 422, code: 'request_token_budget' })
  }
  const job = { id, fingerprint, plan: { ...plan, jobId: id }, status: 'waiting', reason: 'Waiting for earlier requests.', until: null, controller: new AbortController() }
  jobs.set(id, job)
  waiting.push(job)
  void drain()
  return job
 }

 function cancel(id) {
  const job = jobs.get(id)
  if (!job && /^[a-z0-9-]{16,64}$/i.test(id)) {
   pruneHistory()
   jobs.set(id, { id, status: 'cancelled', finishedAt: now() })
   return
  }
  if (job && job.finishedAt == null) {
   job.controller.abort()
   const index = waiting.indexOf(job)
   if (index !== -1) {
    waiting.splice(index, 1)
    job.plan = null
    job.finishedAt = now()
   }
   job.status = 'cancelled'
  }
 }

 function snapshot(job) {
  return {
   id: job.id, status: job.status,
   ...(job.status === 'waiting' ? { reason: job.reason, retrying: Boolean(job.retrying), retryAfter: job.until == null ? null : Math.max(0, Math.ceil((job.until - now()) / 1000)) } : {}),
  }
 }

 return { enqueue, cancel, snapshot, get: id => jobs.get(id) }
}
