import { describeGroqLimit, readGroqLimits } from './groqRateLimits.js'

function count(value) {
 return Number.isSafeInteger(value) && value >= 0 ? value : null
}

export function requestMetrics(plan) {
 const parts = plan.request.messages.flatMap(message => message.content)
 const textParts = parts.filter(part => part.type === 'text')
 const prompt = textParts.map(part => part.text).join('')
 const instructions = textParts[0]?.text ?? ''
 const source = plan.method === 'text' ? textParts[1]?.text ?? '' : ''
 const reasoningEffort = plan.request.reasoning_effort ?? null
 return {
  jobId: plan.jobId ?? null,
  model: plan.request.model,
  method: plan.method,
  pages: plan.count,
  imageCount: parts.filter(part => part.type === 'image_url').length,
  promptChars: prompt.length,
  promptBytes: Buffer.byteLength(prompt),
  instructionChars: instructions.length,
  sourceTextChars: source.length,
  sourceTextBytes: Buffer.byteLength(source),
  maxOutputTokens: plan.request.max_completion_tokens,
  estimatedRequestTokens: plan.estimatedTokens,
  reasoningEffort,
  thinkingEnabled: reasoningEffort == null ? null : reasoningEffort !== 'none',
 }
}

function usageMetrics(usage) {
 const outputTokens = count(usage?.completion_tokens ?? usage?.output_tokens)
 const reasoningTokens = count(usage?.completion_tokens_details?.reasoning_tokens ?? usage?.output_tokens_details?.reasoning_tokens)
 return {
  inputTokens: count(usage?.prompt_tokens ?? usage?.input_tokens),
  outputTokens,
  reasoningTokens,
  outputTokensWithoutReasoning: outputTokens !== null && reasoningTokens !== null && outputTokens >= reasoningTokens ? outputTokens - reasoningTokens : null,
  totalTokens: count(usage?.total_tokens),
  cachedInputTokens: count(usage?.prompt_tokens_details?.cached_tokens ?? usage?.input_tokens_details?.cached_tokens),
 }
}

function rateHeaders(headers) {
 const entries = typeof headers?.entries === 'function' ? headers.entries() : Object.entries(headers ?? {})
 return Object.fromEntries(Array.from(entries).flatMap(([name, value]) => {
  const key = name.toLowerCase()
  if (!/^(?:retry-after|x-ratelimit-(?:limit|remaining|reset)-[a-z-]+)$/.test(key)) return []
  const raw = String(value).slice(0, 80)
  return (
   /^\d+(?:\.\d+)?$/.test(raw) || /^(?:\d+(?:\.\d+)?(?:ms|[smhd]))+$/.test(raw)
   || (key === 'retry-after' && /^[A-Za-z]{3}, \d{2} [A-Za-z]{3} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(raw) && Number.isFinite(Date.parse(raw)))
  ) ? [[key, raw]] : []
 }))
}

function messageRedactor(plan, apiKey) {
 const images = plan.request.messages.flatMap(message => message.content)
  .filter(part => part.type === 'image_url')
  .map(part => part.image_url.url.split(',', 2)[1] ?? '')
 return value => {
  if (typeof value !== 'string') return null
  const safe = apiKey ? value.replaceAll(apiKey, '[redacted key]') : value
  return safe.slice(0, 4000)
   .replace(/\bBearer\s+[^\s"',;}]+/gi, 'Bearer [redacted key]')
   .replace(/\bgsk_[\w-]+/gi, '[redacted key]')
   .replace(/data:[^,\s"']{1,160};base64,[^\s"']*/gi, '[redacted image]')
   .replace(/[A-Za-z0-9+/_-]{8,}={0,2}/g, part => images.some(image => image.includes(part)) ? '[redacted image]'
    : apiKey?.includes(part) ? '[redacted key]' : part.length >= 48 ? '[redacted token]' : part)
   .replace(/[\u0000-\u001f\u007f]/g, ' ')
 }
}

function providerLabel(value) {
 return typeof value === 'string' && /^[a-z][a-z0-9_-]{0,63}$/i.test(value) && !/^gsk_/i.test(value) ? value : null
}

export function groqErrorDiagnostics(plan, error, apiKey = process.env.GROQ_API_KEY?.trim()) {
 const payload = error.error
 const detail = payload?.error ?? payload
 const redact = messageRedactor(plan, apiKey)
 const headers = rateHeaders(error.headers)
 const rate = error.status === 429 ? describeGroqLimit(error, plan.estimatedTokens) : null
 return {
  request: requestMetrics(plan),
  upstreamError: {
   message: redact(detail?.message ?? (payload == null ? error.message : null)),
   status: count(error.status),
   type: providerLabel(redact(detail?.type)) ?? providerLabel(error.constructor?.name),
   code: providerLabel(redact(detail?.code)),
  },
  rateLimitHeaders: headers,
  limits: readGroqLimits(headers),
  quota: rate?.quota ?? null,
  retryAfterSeconds: rate?.retryAfter ?? null,
  usage: usageMetrics(payload?.usage ?? detail?.usage),
 }
}

export function groqCompletionDiagnostics(plan, completion, response) {
 const headers = rateHeaders(response?.headers)
 return {
  request: requestMetrics(plan),
  status: count(response?.status),
  finishReason: providerLabel(completion.choices?.[0]?.finish_reason),
  rateLimitHeaders: headers,
  limits: readGroqLimits(headers),
  usage: usageMetrics(completion.usage),
 }
}
