import { menuImageLimit, menuImageLimitMessage, menuImageMime } from '../../shared/menuImage'

const apiOrigin = (import.meta.env.VITE_MENU_API_URL || '').trim().replace(/\/+$/, '')
export const extractionAvailable = Boolean(apiOrigin) || import.meta.env.MODE !== 'github-pages'
export const extractionSetupNotice = 'AI extraction requires a configured backend. You can import a menu JSON file here.'

export function menuFileKind(file) {
 const mime = file.type.toLowerCase()
 const name = file.name.toLowerCase()
 if (mime === 'application/json' || name.endsWith('.json')) return 'json'
 if (mime === 'application/pdf' || name.endsWith('.pdf')) return 'pdf'
 if (/^image\/(jpe?g|png|webp)$/.test(mime) || /\.(jpe?g|png|webp)$/.test(name)) return 'image'
 return null
}

export async function prepareMenuImage(file, signal) {
 const mime = menuImageMime(new Uint8Array(await file.slice(0, 16).arrayBuffer()))
 if (!mime) throw new Error('Choose a valid JPG, PNG, or WEBP image.')
 signal?.throwIfAborted()
 const bitmap = await createImageBitmap(file).catch(() => { throw new Error('This image could not be opened. Try saving it as JPG or PNG.') })
 try {
  const longest = Math.max(bitmap.width, bitmap.height)
  if (file.size < menuImageLimit && longest <= 3600) return new File([file], file.name, { type: mime })
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) throw new Error('This browser could not resize the image.')
  const startingSize = Math.min(longest, 3600)
  for (const [scale, quality] of [[1, 0.92], [1, 0.84], [0.85, 0.88], [0.72, 0.84], [0.6, 0.8]]) {
   signal?.throwIfAborted()
   const ratio = startingSize * scale / longest
   canvas.width = Math.max(1, Math.round(bitmap.width * ratio))
   canvas.height = Math.max(1, Math.round(bitmap.height * ratio))
   context.fillStyle = '#fff'
   context.fillRect(0, 0, canvas.width, canvas.height)
   context.imageSmoothingQuality = 'high'
   context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
   const result = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality))
   if (result?.type === 'image/jpeg' && result.size < menuImageLimit) {
    return new File([result], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })
   }
  }
  throw new Error(`${menuImageLimitMessage} Try cropping empty margins or uploading a clearer, smaller image.`)
 } finally {
  bitmap.close()
 }
}

export async function splitMenuImage(file, signal) {
 const image = await createImageBitmap(file)
 try {
  if (image.height < 320) return []
  const middle = Math.floor(image.height / 2)
  const overlap = Math.ceil(image.height * 0.02)
  const sections = []
  for (const [start, end] of [[0, middle + overlap], [middle - overlap, image.height]]) {
   signal.throwIfAborted()
   const canvas = document.createElement('canvas')
   canvas.width = image.width
   canvas.height = end - start
   const context = canvas.getContext('2d', { alpha: false })
   context.fillStyle = '#fff'
   context.fillRect(0, 0, canvas.width, canvas.height)
   context.drawImage(image, 0, start, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height)
   const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92))
   if (!blob) throw new Error('Could not create a smaller image section.')
   sections.push(await prepareMenuImage(new File([blob], 'menu-section.jpg', { type: 'image/jpeg' }), signal))
  }
  return sections
 } finally { image.close() }
}

export function splitMenuText(text) {
 if (text.length < 200) return []
 const center = Math.floor(text.length / 2)
 const closest = pattern => Array.from(text.matchAll(pattern), match => match.index)
  .filter(index => index >= text.length / 4 && index <= text.length * 0.75)
  .sort((left, right) => Math.abs(left - center) - Math.abs(right - center))[0]
 const boundary = closest(/\n/g) ?? closest(/\s/g)
 if (boundary == null) {
  const characters = Array.from(text)
  const middle = Math.floor(characters.length / 2)
  return [characters.slice(0, middle).join(''), characters.slice(middle).join('')]
 }
 return [text.slice(0, boundary).trim(), text.slice(boundary).trim()].filter(Boolean)
}

function checkResponse(response, payload) {
 if (!response.ok) {
  const error = new Error(payload?.error || (apiOrigin
   ? 'The hosted extraction server is unavailable. Try again shortly.'
   : 'The extraction server is unavailable. Start it with npm run dev:api and try again.'))
  error.code = payload?.code
  throw error
 }
 return payload
}

function delayPoll(signal) {
 signal.throwIfAborted()
 return new Promise((resolve, reject) => {
  function abort() { clearTimeout(timer); reject(signal.reason) }
  const timer = setTimeout(() => {
   signal.removeEventListener('abort', abort)
   resolve()
  }, 750)
  signal.addEventListener('abort', abort, { once: true })
 })
}

export async function extractMenuBatch(files, { signal, text, extended, sectionDepth, onState } = {}) {
 if (!extractionAvailable) throw new Error(extractionSetupNotice)
 const id = Array.from(crypto.getRandomValues(new Uint32Array(4)), value => value.toString(16).padStart(8, '0')).join('')
 const path = `${apiOrigin}/api/menu/extract`
 const statusPath = `${path}/${id}`
 let body
 const headers = { 'X-Menu-Job-Id': id }
 const params = new URLSearchParams()
 if (extended) params.set('budget', 'extended')
 if (sectionDepth) params.set('section', sectionDepth)
 const endpoint = params.size ? `${path}?${params}` : path
 if (text) {
  body = JSON.stringify({ text })
  headers['Content-Type'] = 'application/json'
 } else {
  if (files.length !== 1) throw new Error('Select one menu page per request.')
  body = new FormData()
  for (const file of files) {
   if (file.size > menuImageLimit) throw new Error(menuImageLimitMessage)
   body.append('image', file)
  }
 }
 let complete = false
 try {
  let response
  try {
   response = await fetch(endpoint, { method: 'POST', body, headers, signal })
  } catch (error) {
   signal.throwIfAborted()
   // A lost acknowledgment can be retried with the same ID without submitting a second Groq request.
   response = await fetch(endpoint, { method: 'POST', body, headers, signal })
  }
  let payload = checkResponse(response, await response.json().catch(() => null))
  let interruptedPolls = 0
  while (payload?.status === 'waiting' || payload?.status === 'processing') {
   onState?.(payload)
   await delayPoll(signal)
   try {
    response = await fetch(statusPath, { signal, cache: 'no-store' })
   } catch (error) {
    signal.throwIfAborted()
    if (++interruptedPolls <= 3) continue
    throw new Error('The connection to the extraction queue was interrupted.')
   }
   interruptedPolls = 0
   payload = checkResponse(response, await response.json().catch(() => null))
  }
  const menus = payload?.menus ?? (payload?.menu ? [payload.menu] : [])
  if (!Array.isArray(menus) || menus.length !== 1) {
   throw Object.assign(new Error('The server did not return a result for this page.'), { code: 'invalid_model_output' })
  }
  complete = true
  return menus
 } finally {
  if (!complete) void fetch(statusPath, { method: 'DELETE', keepalive: true }).catch(() => {})
 }
}

