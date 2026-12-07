import express from 'express'
import multer from 'multer'
import { createHash, randomUUID } from 'node:crypto'
import { menuImageLimit, menuImageLimitMessage, menuImageMime } from '../shared/menuImage.js'
import { menuTextLimit } from '../shared/menuText.js'
import { extractPlannedMenu, planMenuExtraction, ExtractionResultError } from './menuExtraction.js'
import { createMenuRequestQueue } from './menuRequestQueue.js'

const upload = multer({
 storage: multer.memoryStorage(),
 limits: { fileSize: menuImageLimit, files: 1, fields: 0, parts: 2 },
}).array('image', 1)
const unsupportedImage = 'Upload a valid JPG, JPEG, PNG, or WEBP menu image.'
const json = express.json({ limit: '40kb' })

function sendJobError(response, error) {
 if (error.code === 'request_token_budget') return response.status(422).json({ error: error.message, code: error.code })
 if (error.code === 'rate_retry_exhausted') return response.status(429).json({ error: error.message, code: error.code })
 if (error instanceof ExtractionResultError) return response.status(error.status).json({ error: error.message, code: error.code })
 if ([401, 403, 404].includes(error.status)) return response.status(503).json({ error: 'Groq rejected the server credentials or model access. Check the API key and model permissions.' })
 const upstreamCode = error.error?.error?.code ?? error.error?.code
 if (upstreamCode === 'json_validate_failed') return response.status(502).json({ error: 'Groq returned incomplete or invalid menu JSON.', code: 'invalid_model_output' })
 if (error.status === 400 || error.status === 422) return response.status(502).json({ error: 'Groq could not process this page or return valid menu JSON.' })
 if (error.status === 413) return response.status(413).json({ error: 'Groq rejected the image size. Reduce the image size and retry.' })
 if (error.name === 'APIConnectionTimeoutError' || error.status === 504) return response.status(504).json({ error: 'Groq took too long to respond. Please retry.' })
 return response.status(502).json({ error: 'Could not reach Groq. Check your network and try again.' })
}

function localRequest(request, response, next) {
 const host = request.get('host') ?? ''
 const origin = request.get('origin')
 const localHost = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i.test(host)
 if (!localHost || (origin && origin !== `http://${host}` && origin !== `https://${host}`)
  || request.get('sec-fetch-site') === 'cross-site') {
  return response.status(403).json({ error: 'Menu extraction is only available from the local dashboard.' })
 }
 next()
}

export function createMenuApi(client, queueOptions = {}, { hosted = false, allowedOrigin } = {}) {
 const app = express()
 app.disable('x-powered-by')
 app.get('/health', (request, response) => response.json({ status: 'ok' }))
 app.use('/api/menu/extract', (request, response, next) => {
  if (!hosted) return localRequest(request, response, next)

  response.vary('Origin')
  if (!allowedOrigin || request.get('origin') !== allowedOrigin) {
   return response.status(403).json({ error: 'This dashboard origin is not allowed to use menu extraction.' })
  }

  response.set('Access-Control-Allow-Origin', allowedOrigin)
  if (request.method === 'OPTIONS') {
   response.set('Access-Control-Allow-Methods', 'GET, POST, DELETE')
   response.set('Access-Control-Allow-Headers', 'Content-Type, X-Menu-Job-Id')
   return response.status(204).end()
  }
  next()
 })
 let pending = 0
 const queue = createMenuRequestQueue({
  ...queueOptions,
  execute: (plan, signal, observe, reportUsage) => extractPlannedMenu(client, plan, signal, observe, reportUsage),
 })
 app.post('/api/menu/extract', (request, response, next) => {
  response.set('Cache-Control', 'no-store')
  if (!request.is(['multipart/form-data', 'application/json'])) return response.status(400).json({ error: 'Send paginated menu images or one page of selectable PDF text.' })
  if (pending >= 16) return response.status(503).json({ error: 'Too many page uploads are in progress. Try again shortly.' })
  pending++
  response.on('close', () => {
   pending--
  })
  next()
 }, (request, response, next) => (request.is('application/json') ? json : upload)(request, response, next), (request, response) => {
  const images = []
  const isText = request.is('application/json')
  const text = isText && typeof request.body?.text === 'string' ? request.body.text.trim() : ''
  if (isText && (!text || Buffer.byteLength(text) > menuTextLimit)) return response.status(400).json({ error: 'Send one nonempty PDF text page under the text size limit.' })
  if (!isText && !request.files?.length) return response.status(400).json({ error: 'Select at least one menu image first.' })
  for (const [index, file] of (request.files ?? []).entries()) {
   const mime = menuImageMime(file.buffer)
   if (!mime || (![mime, 'application/octet-stream'].includes(file.mimetype)
    && !(mime === 'image/jpeg' && file.mimetype === 'image/jpg'))) {
    return response.status(415).json({ error: `Image ${index + 1}: ${unsupportedImage}` })
   }
   images.push({ buffer: file.buffer, mime })
  }
  if (!client) return response.status(503).json({ error: 'Set GROQ_API_KEY in the server environment and restart the backend.' })
  const sectionDepth = /^[1-3]$/.test(request.query.section ?? '') ? Number(request.query.section) : 0
  const plan = planMenuExtraction({ images, text, extended: request.query.budget === 'extended', sectionDepth })
  const id = request.get('x-menu-job-id') ?? randomUUID()
  if (!/^[a-z0-9-]{16,64}$/i.test(id)) return response.status(400).json({ error: 'The extraction request ID is invalid.' })
  const fingerprint = createHash('sha256').update(JSON.stringify(plan.request)).digest('hex')
  try {
   const job = queue.enqueue(id, fingerprint, plan)
   response.status(202).json(queue.snapshot(job))
  } catch (error) {
   response.status(error.status ?? 500).json({ error: error.status ? error.message : 'Could not queue the page.', code: error.code })
  }
 })
 app.get('/api/menu/extract/:id', (request, response) => {
  response.set('Cache-Control', 'no-store')
  const job = queue.get(request.params.id)
  if (!job) return response.status(404).json({ error: 'This extraction job is no longer available.' })
  if (job.status === 'failed') return sendJobError(response, job.error)
  const state = queue.snapshot(job)
  response.json(job.status === 'complete' ? { ...state, menus: job.menus, menu: job.menus[0] } : state)
 })
 app.delete('/api/menu/extract/:id', (request, response) => {
  queue.cancel(request.params.id)
  response.status(204).end()
 })
 app.use('/api/menu/extract', (error, request, response, next) => {
  if (response.headersSent) return next(error)
  if (error.code === 'LIMIT_FILE_SIZE') return response.status(413).json({ error: menuImageLimitMessage })
  if (['LIMIT_FILE_COUNT', 'LIMIT_PART_COUNT', 'LIMIT_UNEXPECTED_FILE'].includes(error.code)) {
   return response.status(400).json({ error: 'Send one image per extraction request.' })
  }
  response.status(400).json({ error: 'The upload could not be read. Check the selected images and try again.' })
 })
 return app
}
