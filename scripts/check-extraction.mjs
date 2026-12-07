import assert from 'node:assert/strict'
import { once } from 'node:events'
import { test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import sharp from 'sharp'
import { createMenuApi } from '../server/app.js'
import { extractionModel, parseExtractedMenu, parseExtractedPages, planMenuExtraction } from '../server/menuExtraction.js'
import { groqCompletionDiagnostics, groqErrorDiagnostics } from '../server/groqDiagnostics.js'
import { menuImageLimit, menuImageMime } from '../shared/menuImage.js'
import { makeMenuBatches, mergeMenuPages } from '../src/data/menuBatch.js'
import { reconstructMenuText } from '../src/data/pdfMenuText.js'
import { createGroqPacer, describeGroqLimit, durationSeconds } from '../server/groqRateLimits.js'

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/xv8AAAAASUVORK5CYII=', 'base64')
const result = {
 restaurant: { name: '山の台所', currency: 'JPY' },
 categories: [
  { name: '前菜', items: [{ name: '枝豆', price: 500, dietaryInformation: ['ヴィーガン'], image: 'https://example.test/ignored' }] },
  { name: null, items: [{ name: '天ぷら', price: null, reviewNotes: ['Price is cropped.'] }] },
 ],
}

test('validates and preserves multilingual data and order without inventing content', () => {
 const menu = parseExtractedMenu(JSON.stringify(result))
 assert.equal(menu.restaurant.currency, 'JPY')
 assert.deepEqual(menu.categories.map(category => category.name), ['前菜', ''])
 assert.deepEqual(menu.categories.flatMap(category => category.items).map(item => item.name), ['枝豆', '天ぷら'])
 const [first, second] = menu.categories
 assert.deepEqual(first.items[0].dietaryInformation, ['ヴィーガン'])
 assert.equal(first.items[0].image, '')
 assert.equal(first.items[0].description, '')
 assert.equal(second.items[0].price, null)
 assert.equal(second.items[0].currency, null)
 assert.ok(second.reviewNotes.length)
 assert.ok(second.items[0].reviewNotes.includes('Price is cropped.'))
 assert.throws(() => parseExtractedMenu('{bad JSON}'), /invalid menu/)
 assert.throws(() => parseExtractedMenu('{"categories":[]}'), /No readable dishes/)
 assert.throws(() => parseExtractedMenu(JSON.stringify({ categories: [{ items: [{ name: 'Dish', price: '5' }] }] })), /invalid menu/)
 const ambiguous = parseExtractedMenu(JSON.stringify({ categories: [{ name: 'Lunch', items: [{ name: 'Dish', price: 5 }] }] }))
 assert.equal(ambiguous.restaurant.currency, null)
 assert.ok(ambiguous.categories[0].items[0].reviewNotes.includes('Currency is not confirmed.'))
})

test('recognizes supported image signatures', () => {
 assert.equal(menuImageMime(png), 'image/png')
 assert.equal(menuImageMime(Buffer.from([255, 216, 255])), 'image/jpeg')
 assert.equal(menuImageMime(Buffer.from('RIFF\0\0\0\0WEBPVP8X')), 'image/webp')
 assert.equal(menuImageMime(Buffer.from('RIFF\0\0\0\0WEBPXXXX')), null)
 assert.equal(menuImageMime(Buffer.from('not an image')), null)
})

test('logs Groq diagnostics without API keys, image data, or original request contents', () => {
 const secret = 'gsk_example_key_for_diagnostics'
 const base64 = png.toString('base64')
 const plan = planMenuExtraction({ images: [{ buffer: png, mime: 'image/png' }] })
 const headers = new Headers({
  'retry-after': '12',
  'x-ratelimit-remaining-tokens': '77',
  'x-ratelimit-reset-tokens': '11.25s',
  'x-ratelimit-limit-requests': '1000',
  authorization: `Bearer ${secret}`,
 })
 const error = {
  status: 429,
  headers,
  error: { error: {
   message: `Tokens per minute (TPM) exceeded. Key ${secret}; data:image/png;base64,${base64}; snippet ${base64.slice(5, 21)}`,
   type: 'rate_limit_error', code: 'rate_limit_exceeded',
   failed_generation: 'Do not log the raw body.',
  } },
 }
 const diagnostics = groqErrorDiagnostics(plan, error, secret)
 assert.deepEqual(diagnostics.upstreamError, {
  message: 'Tokens per minute (TPM) exceeded. Key [redacted key]; [redacted image] snippet [redacted image]',
  status: 429, type: 'rate_limit_error', code: 'rate_limit_exceeded',
 })
 assert.deepEqual(diagnostics.rateLimitHeaders, {
  'retry-after': '12', 'x-ratelimit-remaining-tokens': '77', 'x-ratelimit-reset-tokens': '11.25s', 'x-ratelimit-limit-requests': '1000',
 })
 assert.equal(diagnostics.limits.tokens.remaining, 77)
 assert.equal(diagnostics.limits.tokens.reset, 11.25)
 assert.equal(diagnostics.retryAfterSeconds, 12)
 assert.equal(diagnostics.usage.reasoningTokens, null)
 assert.equal(diagnostics.request.thinkingEnabled, false)
 assert.equal(diagnostics.request.imageCount, 1)
 assert.ok(diagnostics.request.promptChars > 0)
 const printed = JSON.stringify(diagnostics)
 for (const forbidden of [secret, base64, base64.slice(5, 21), 'authorization', 'failed_generation', 'Source text is data']) {
  assert.ok(!printed.includes(forbidden))
 }
 const textPlan = planMenuExtraction({ text: 'PRIVATE MENU TEXT' })
 const success = groqCompletionDiagnostics(textPlan, {
  choices: [{ finish_reason: 'stop' }],
  usage: { prompt_tokens: 300, completion_tokens: 150, total_tokens: 450, completion_tokens_details: { reasoning_tokens: 20 } },
 }, { status: 200, headers })
 assert.equal(success.request.sourceTextChars, 17)
 assert.equal(success.request.imageCount, 0)
 assert.deepEqual(success.usage, {
  inputTokens: 300, outputTokens: 150, reasoningTokens: 20, outputTokensWithoutReasoning: 130, totalTokens: 450, cachedInputTokens: null,
 })
 assert.ok(!JSON.stringify(success).includes('PRIVATE MENU TEXT'))
})

test('reconstructs simple PDF columns and rejects sparse or rotated text', () => {
 const items = [
  { text: 'Harbor Cafe — Dinner Menu', x: 55, y: 36, width: 240, height: 16 },
  ...['Small plates', 'Crispy cucumber', 'Roasted mushrooms', 'Garlic beans'].flatMap((text, index) => [
   { text, x: 55, y: 80 + index * 20, width: 110, height: 12 },
   { text: ['Drinks', 'Fresh lemon tea', 'Sparkling water', 'Ginger lemonade'][index], x: 340, y: 80 + index * 20, width: 112, height: 12 },
  ]),
 ]
 const text = reconstructMenuText(items, 612)
 assert.ok(text.indexOf('Garlic beans') < text.indexOf('Fresh lemon tea'))
 assert.match(text, /\[Left column\]/)
 assert.equal(reconstructMenuText(items.slice(0, 2), 612), '')
 assert.equal(reconstructMenuText([{ ...items[0], complex: true }, ...items.slice(1)], 612), '')
})

test('identifies the quota and paces using Groq limits and Retry-After', () => {
 let time = 0
 const pacer = createGroqPacer(() => time)
 assert.equal(durationSeconds('2m59.56s'), 179.56)
 const rate = describeGroqLimit({
  error: { error: { message: 'Rate limit reached on tokens per minute (TPM): Limit 8000, Used 7000, Requested 2800' } },
  headers: new Headers({ 'retry-after': '2', 'x-ratelimit-remaining-tokens': '1000', 'x-ratelimit-reset-tokens': '1s' }),
 }, 2800, time)
 assert.equal(rate.quota, 'tokens per minute')
 assert.equal(rate.retryAfter, 2)
 assert.equal(rate.requestTooLarge, false)
 assert.equal(describeGroqLimit({ message: 'TPM: Limit 2,000, Requested 2,500' }, 2500, time).requestTooLarge, true)
 pacer.block(rate)
 assert.deepEqual(pacer.next(2800), { quota: 'tokens per minute', retryAfter: 2 })
 time = 2100
 assert.equal(pacer.next(2800), null)
})

test('orders model pages and rejects incomplete or duplicated page numbers', () => {
 const pages = [{ page: 2, restaurant: { name: 'Second' }, categories: [] }, { page: 1, ...result }]
 const ordered = parseExtractedPages(JSON.stringify({ pages }), 2)
 assert.equal(ordered[0].restaurant.name, '山の台所')
 assert.equal(ordered[1].restaurant.name, 'Second')
 assert.match(ordered[1].reviewNotes.join(' '), /No readable dish/)
 assert.throws(() => parseExtractedPages(JSON.stringify({ pages }), 3), /invalid menu/)
 assert.throws(() => parseExtractedPages(JSON.stringify({ pages: [pages[0], pages[0]] }), 2), /invalid menu/)
})

test('batch planning preserves pending page order and cached results', () => {
 const pages = Array.from({ length: 8 }, (_, index) => ({ id: `page-${index + 1}` }))
 assert.deepEqual(makeMenuBatches(pages, new Map()).map(batch => batch.pages.length), Array(8).fill(1))
 const completed = new Map(pages.slice(0, 3).map(page => [page.id, true]))
 const reordered = [...pages.slice(3, 5), ...pages.slice(0, 3), ...pages.slice(5)]
 const batches = makeMenuBatches(reordered, completed)
 assert.deepEqual(batches.map(batch => batch.status), ['waiting', 'waiting', 'complete', 'complete', 'complete', 'waiting', 'waiting', 'waiting'])
 assert.deepEqual(batches.flatMap(batch => batch.pages), reordered)
 const hybrid = [{ id: 'text-1', text: 'hello' }, pages[0], pages[1], { id: 'text-2', text: 'world' }]
 assert.deepEqual(makeMenuBatches(hybrid, new Map()).map(batch => [batch.method, batch.pages.length]), [['text', 1], ['vision', 1], ['vision', 1], ['text', 1]])
})

test('merges categories in first-seen order and flags duplicates without dropping variations', () => {
 const first = parseExtractedMenu(JSON.stringify({ restaurant: { name: 'Corner Café', currency: 'CAD' }, categories: [
  { name: 'Sides', description: 'For sharing', items: [{ name: 'Fries', description: 'Small', price: 5 }] },
  { name: 'Soup', items: [{ name: 'Miso', price: 7 }] },
 ] }))
 const second = parseExtractedMenu(JSON.stringify({ restaurant: { name: 'Harbor Café', currency: 'USD' }, categories: [
  { name: ' sides ', description: 'Served hot', items: [{ name: 'FRIES', description: 'Large', price: 9 }, { name: 'Salad', price: 8 }] },
  { name: 'Drinks', items: [{ name: 'Tea', price: null }] },
 ] }))
 const third = parseExtractedMenu(JSON.stringify({ categories: [
  { name: 'Sides', items: [{ name: 'FRIES', description: 'Large', price: 9, currency: 'USD' }, { name: 'Bread', price: 4 }] },
 ] }))
 const merged = mergeMenuPages([first, second, third])
 assert.deepEqual(merged.categories.map(category => category.name), ['Sides', 'Soup', 'Drinks'])
 const sides = merged.categories[0]
 assert.deepEqual(sides.items.map(item => [item.name, item.price, item.currency]), [
  ['Fries', 5, 'CAD'], ['FRIES', 9, 'USD'], ['Salad', 8, 'USD'], ['FRIES', 9, 'USD'], ['Bread', 4, null],
 ])
 assert.deepEqual(sides.items.filter(item => item.name.toLowerCase() === 'fries').map(item => item.description), ['Small', 'Large', 'Large'])
 assert.match(sides.items[0].reviewNotes.join(' '), /different details/)
 assert.match(sides.reviewNotes.join(' '), /description differs/)
 assert.match(merged.reviewNotes.join(' '), /Restaurant name differs/)
 assert.match(merged.reviewNotes.join(' '), /different currencies/)
 assert.equal(merged.restaurant.currency, null)
 assert.equal(merged.categories[2].items[0].price, null)
 assert.equal(first.categories[0].items[0].currency, null)
})

async function startApi(client, context, queueOptions = {}, accessOptions) {
 const server = createMenuApi(client, { windowMs: 25, requestSpacingMs: 0, retryBaseSeconds: 0.002, ...queueOptions }, accessOptions).listen(0, '127.0.0.1')
 await once(server, 'listening')
 context.after(() => new Promise(resolve => server.close(resolve)))
 return `http://127.0.0.1:${server.address().port}/api/menu/extract`
}

async function finishJob(accepted, headers) {
 if (accepted.status !== 202) return accepted
 const { id } = await accepted.json()
 const url = new URL(accepted.url)
 url.pathname += `/${id}`
 url.search = ''
 for (let attempt = 0; attempt < 150; attempt++) {
  const response = await fetch(url, { headers })
  if (!response.ok || ['complete', 'cancelled'].includes((await response.clone().json()).status)) return response
  await wait(5)
 }
 assert.fail('The queue job did not complete.')
}

function upload(endpoint, { content = png, type = 'image/png', headers } = {}) {
 const body = new FormData()
 body.append('image', new Blob([content], { type }), 'menu.png')
 return fetch(endpoint, { method: 'POST', body, headers })
}

test('multipart endpoint builds a vision request and validates the model response', async context => {
 let calls = 0
 let mode = 'success'
 const client = { chat: { completions: { async create(request) {
  calls++
  assert.equal(request.model, extractionModel)
  assert.deepEqual(request.response_format, { type: 'json_object' })
  assert.equal(request.messages[0].content[1].image_url.url, `data:image/png;base64,${png.toString('base64')}`)
  if (mode === 'rate-limit') throw Object.assign(new Error('upstream rate limit'), { status: 429, headers: { 'retry-after': '0' } })
  return { choices: [{ finish_reason: 'stop', message: { content: mode === 'invalid' ? '{}' : JSON.stringify(result) } }] }
 } } } }
 const endpoint = await startApi(client, context)
 const success = await finishJob(await upload(endpoint))
 assert.equal(success.status, 200)
 assert.equal((await success.json()).menu.categories[0].items[0].name, '枝豆')
 mode = 'invalid'
 assert.equal((await finishJob(await upload(endpoint))).status, 502)
 mode = 'rate-limit'
 const limited = await finishJob(await upload(endpoint))
 assert.equal(limited.status, 429)
 assert.equal((await limited.json()).code, 'rate_retry_exhausted')
 assert.equal((await upload(endpoint, { content: 'pretend image' })).status, 415)
 assert.equal((await upload(endpoint, { type: 'image/webp' })).status, 415)
 assert.equal((await upload(endpoint, { content: Buffer.alloc(menuImageLimit + 1) })).status, 413)
 assert.equal((await upload(endpoint, { headers: { Origin: 'https://example.test' } })).status, 403)
 assert.equal((await fetch(endpoint, { method: 'POST', body: '{}' })).status, 400)
 assert.equal(calls, 6)
})

test('missing API key returns a helpful setup error', async context => {
 const endpoint = await startApi(null, context)
 const response = await upload(endpoint)
 assert.equal(response.status, 503)
 assert.match((await response.json()).error, /GROQ_API_KEY/)
})

test('crops and matches photos on local and hosted API paths without using model-supplied images', async context => {
 const photo = color => ({ create: { width: 160, height: 120, channels: 3, background: color } })
 const page = await sharp({ create: { width: 400, height: 300, channels: 3, background: 'white' } })
  .composite([
   { input: await sharp(photo('red')).png().toBuffer(), left: 20, top: 30 },
   { input: await sharp(photo('blue')).png().toBuffer(), left: 220, top: 30 },
  ]).png().toBuffer()
 const items = [
  { name: 'Tomato soup', photoBox: [50, 100, 450, 500], image: 'https://example.test/ignored' },
  { name: 'Blueberry tart', photoBox: [550, 100, 950, 500] },
  { name: 'Tea', photoBox: [-10, 100, 120, 500] },
  { name: 'Coffee' },
  { name: 'First ambiguous dish', photoBox: [50, 550, 450, 950] },
  { name: 'Second ambiguous dish', photoBox: [50, 550, 450, 950] },
 ]
 const client = { chat: { completions: { async create(request) {
  assert.match(request.messages[0].content[0].text, /photoBox.*0–1000/)
  return { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ categories: [{ name: 'Lunch', items }] }) } }] }
 } } } }
 const allowedOrigin = 'https://hochi0427.github.io'
 for (const hosted of [false, true]) {
  const endpoint = await startApi(client, context, {}, { hosted, allowedOrigin })
  const headers = hosted ? { Origin: allowedOrigin } : {}
  const done = await finishJob(await upload(endpoint, { content: page, headers }), headers)
  assert.equal(done.status, 200)
  const dishes = (await done.json()).menu.categories[0].items
  for (const [index, channel] of [[0, 0], [1, 2]]) {
   const dish = dishes[index]
   assert.equal(dish.name, items[index].name)
   assert.match(dish.image, /^data:image\/jpeg;base64,/)
   assert.equal(Object.hasOwn(dish, 'photoBox'), false)
   const crop = sharp(Buffer.from(dish.image.split(',')[1], 'base64'))
   const { width, height } = await crop.metadata()
   assert.deepEqual([width, height], [160, 120])
   const { channels } = await crop.stats()
   assert.ok(channels[channel].mean > 240)
   assert.ok(channels[2 - channel].mean < 12)
  }
  assert.ok(dishes.slice(2).every(dish => dish.image === ''))
 }
})

test('hosted API allows GitHub Pages preflights, uploads, polling, and cancellation', async context => {
 const origin = 'https://hochi0427.github.io'
 const headers = { Origin: origin }
 const client = { chat: { completions: { async create() {
  return { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(result) } }] }
 } } } }
 const endpoint = await startApi(client, context, {}, { hosted: true, allowedOrigin: origin })
 const health = await fetch(new URL('/health', endpoint))
 assert.deepEqual(await health.json(), { status: 'ok' })
 const jobId = 'hosted-test-job-id'
 const jobUrl = `${endpoint}/${jobId}`

 for (const [url, method] of [[endpoint, 'POST'], [jobUrl, 'DELETE']]) {
  const preflight = await fetch(url, {
   method: 'OPTIONS',
   headers: { ...headers, 'Access-Control-Request-Method': method, 'Access-Control-Request-Headers': 'content-type,x-menu-job-id' },
  })
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers.get('access-control-allow-origin'), origin)
  assert.match(preflight.headers.get('access-control-allow-methods'), new RegExp(method))
  assert.match(preflight.headers.get('access-control-allow-headers'), /X-Menu-Job-Id/i)
 }

 const denied = await fetch(endpoint, { method: 'OPTIONS', headers: { Origin: 'https://example.test' } })
 assert.equal(denied.status, 403)
 assert.equal(denied.headers.get('access-control-allow-origin'), null)
 assert.equal((await upload(endpoint)).status, 403)
 const accepted = await upload(endpoint, { headers: { ...headers, 'X-Menu-Job-Id': jobId } })
 assert.equal(accepted.status, 202)
 assert.equal(accepted.headers.get('access-control-allow-origin'), origin)
 const done = await finishJob(accepted, headers)
 assert.equal(done.status, 200)
 assert.equal(done.headers.get('access-control-allow-origin'), origin)
 assert.equal((await done.json()).menu.categories[0].items[0].name, '枝豆')
 const cancelled = await fetch(jobUrl, { method: 'DELETE', headers })
 assert.equal(cancelled.status, 204)
 assert.equal(cancelled.headers.get('access-control-allow-origin'), origin)
 const invalid = await upload(endpoint, { content: 'invalid image', headers })
 assert.equal(invalid.status, 415)
 assert.equal(invalid.headers.get('access-control-allow-origin'), origin)
})

test('sends PDF text without images and retries with an explicit higher budget', async context => {
 const budgets = []
 const client = { chat: { completions: { async create(request) {
  budgets.push(request.max_completion_tokens)
  assert.ok(request.messages[0].content.every(part => part.type === 'text'))
  assert.doesNotMatch(request.messages[0].content[0].text, /photoBox/)
  assert.match(request.messages[0].content.at(-1).text, /Harbor Cafe/)
  return { choices: [{ finish_reason: 'stop', message: { content: budgets.length === 1 ? '{"incomplete":true}' : JSON.stringify(result) } }] }
 } } } }
 const endpoint = await startApi(client, context)
 const options = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'Harbor Cafe\nAppetizers\nEdamame 500 JPY' }) }
 const first = await finishJob(await fetch(endpoint, options))
 assert.equal(first.status, 502)
 assert.equal((await first.json()).code, 'output_truncated')
 const second = await finishJob(await fetch(endpoint + '?budget=extended', options))
 assert.equal(second.status, 200)
 assert.equal((await second.json()).menu.restaurant.name, '山の台所')
 assert.deepEqual(budgets, [2500, 4000])
})

test('queues one page at a time, deduplicates submissions, and waits for the rolling budget', async context => {
 const calls = []
 let allowFirst
 let markFirstStarted
 const firstRelease = new Promise(resolve => { allowFirst = resolve })
 const firstStarted = new Promise(resolve => { markFirstStarted = resolve })
 const client = { chat: { completions: { async create(request) {
  calls.push(request.messages[0].content.filter(part => part.type === 'image_url').length)
  if (calls.length === 1) {
   markFirstStarted()
   await firstRelease
  }
  return { usage: { total_tokens: 6000 }, choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(result) } }] }
 } } } }
 const endpoint = await startApi(client, context, { windowMs: 150 })
 const headers = { 'X-Menu-Job-Id': 'first-page-test-id' }
 const first = await upload(endpoint, { headers })
 try {
  assert.equal(first.status, 202)
  const duplicate = await upload(endpoint, { headers })
  assert.equal((await duplicate.json()).id, (await first.clone().json()).id)
  const second = await upload(endpoint)
  assert.equal(second.status, 202)
  assert.equal((await second.clone().json()).status, 'waiting')
  await firstStarted
  assert.deepEqual(calls, [1])
  allowFirst()
  await finishJob(first)
  const status = await (await fetch(`${endpoint}/${(await second.clone().json()).id}`)).json()
  assert.equal(status.status, 'waiting')
  assert.ok(status.retryAfter > 0)
  assert.equal((await finishJob(second)).status, 200)
  assert.deepEqual(calls, [1, 1])
 } finally { allowFirst() }
})

test('rejects over-budget requests before Groq, and cancels queued pages', async context => {
 let calls = 0
 let finishFirst
 const held = new Promise(resolve => { finishFirst = resolve })
 const client = { chat: { completions: { async create() {
  calls++
  await held
  return { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(result) } }] }
 } } } }
 const endpoint = await startApi(client, context)
 const tooLarge = await fetch(endpoint, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'x'.repeat(8800) }),
 })
 assert.equal(tooLarge.status, 422)
 assert.equal((await tooLarge.json()).code, 'request_token_budget')
 const body = new FormData()
 body.append('image', new Blob([png], { type: 'image/png' }), 'one.png')
 body.append('image', new Blob([png], { type: 'image/png' }), 'two.png')
 assert.equal((await fetch(endpoint, { method: 'POST', body })).status, 400)
 assert.equal(calls, 0)
 const first = await upload(endpoint)
 try {
  const second = await (await upload(endpoint)).json()
  assert.equal((await fetch(`${endpoint}/${second.id}`, { method: 'DELETE' })).status, 204)
  finishFirst()
  await finishJob(first)
  assert.equal((await (await fetch(`${endpoint}/${second.id}`)).json()).status, 'cancelled')
  assert.equal(calls, 1)
 } finally { finishFirst() }
})
