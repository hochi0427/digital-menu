function header(headers, key) {
 return headers?.get?.(key) ?? headers?.[key]
}

function numericHeader(headers, key) {
 const value = header(headers, key)
 return /^\d+$/.test(value ?? '') ? Number(value) : null
}

export function durationSeconds(value) {
 if (typeof value !== 'string' || !/^(?:\d+(?:\.\d+)?(?:ms|s|m|h|d))+$/.test(value)) return null
 const unitSeconds = { ms: 0.001, s: 1, m: 60, h: 3600, d: 86400 }
 return [...value.matchAll(/(\d+(?:\.\d+)?)(ms|s|m|h|d)/g)]
  .reduce((sum, match) => sum + Number(match[1]) * unitSeconds[match[2]], 0)
}

export function readGroqLimits(headers) {
 const read = kind => ({
  remaining: numericHeader(headers, `x-ratelimit-remaining-${kind}`),
  reset: durationSeconds(header(headers, `x-ratelimit-reset-${kind}`)),
  limit: numericHeader(headers, `x-ratelimit-limit-${kind}`),
 })
 return { tokens: read('tokens'), requests: read('requests') }
}

export function describeGroqLimit(error, estimatedTokens, now = Date.now()) {
 const limits = readGroqLimits(error.headers)
 const message = String(error.error?.error?.message ?? error.error?.message ?? error.message ?? '')
 const scopes = {
  itpm: 'input tokens per minute', otpm: 'output tokens per minute',
  tpm: 'tokens per minute', tpd: 'tokens per day', rpm: 'requests per minute', rpd: 'requests per day',
 }
 const explicit = message.match(/\b(ITPM|OTPM|TPM|TPD|RPM|RPD)\b/i)?.[0]?.toLowerCase()
 let quota = scopes[explicit] ?? message.match(/\b(?:input |output )?tokens per (?:minute|day)|\brequests per (?:minute|day)/i)?.[0]?.toLowerCase()
 if (!quota && limits.requests.remaining === 0) quota = 'requests per day'
 if (!quota && limits.tokens.remaining !== null && limits.tokens.remaining < estimatedTokens) quota = 'tokens per minute'
 const retry = header(error.headers, 'retry-after')
 const retryDate = typeof retry === 'string' && !/^\d+(?:\.\d+)?$/.test(retry) ? Date.parse(retry) : NaN
 const supplied = /^\d+(?:\.\d+)?$/.test(retry ?? '') ? Number(retry) : Number.isFinite(retryDate) ? (retryDate - now) / 1000 : null
 const reset = quota === 'requests per day' ? limits.requests.reset : quota === 'tokens per minute' ? limits.tokens.reset : null
 const requested = Number(message.match(/limit\s*:?\s*[\d,]+.*?requested\s*:?\s*([\d,]+)/is)?.[1]?.replaceAll(',', ''))
 const capacity = Number(message.match(/limit\s*:?\s*([\d,]+).*?requested/is)?.[1]?.replaceAll(',', ''))
 return {
  quota: quota ?? null,
  retryAfter: supplied === null && reset === null ? null : Math.max(0, Math.ceil(supplied ?? reset)),
  limits,
  requestTooLarge: Number.isFinite(requested) && Number.isFinite(capacity) && requested > capacity,
 }
}

export function createGroqPacer(now = Date.now) {
 let observed
 let blockedUntil = 0
 let blockedQuota = null
 function observe(limits) {
  const time = now()
  observed = Object.fromEntries(Object.entries(limits).map(([kind, entry]) => [
   kind, { ...entry, until: entry.reset === null ? 0 : time + entry.reset * 1000 },
  ]))
 }
 function block(rate) {
  observe(rate.limits)
  const until = now() + (rate.retryAfter ?? 0) * 1000
  if (until > blockedUntil) {
   blockedUntil = until
   blockedQuota = rate.quota
  }
 }
 function next(estimatedTokens) {
  const time = now()
  if (blockedUntil > time) return { quota: blockedQuota, retryAfter: Math.ceil((blockedUntil - time) / 1000) }
  for (const [kind, required, quota] of [['requests', 1, 'requests per day'], ['tokens', estimatedTokens, 'tokens per minute']]) {
   const entry = observed?.[kind]
   if (entry?.until > time && entry.remaining !== null && entry.remaining < required && !(entry.limit && required > entry.limit)) {
    return { quota, retryAfter: Math.ceil((entry.until - time) / 1000) }
   }
  }
  return null
 }
 return { observe, block, next }
}
