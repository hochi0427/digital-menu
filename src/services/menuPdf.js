import { getDocument, GlobalWorkerOptions, OPS, Util } from 'pdfjs-dist/legacy/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import { menuImageLimit } from '../../shared/menuImage'
import { reconstructMenuText } from '../data/pdfMenuText'

GlobalWorkerOptions.workerSrc = workerUrl
const assets = `${import.meta.env.BASE_URL}pdf-assets/`

export async function openMenuPdf(file, signal) {
 const data = new Uint8Array(await file.arrayBuffer())
 signal.throwIfAborted()
 const task = getDocument({
  data,
  cMapUrl: `${assets}cmaps/`,
  standardFontDataUrl: `${assets}standard_fonts/`,
  wasmUrl: `${assets}wasm/`,
  iccUrl: `${assets}iccs/`,
  stopAtErrors: true,
 })
 let closing
 function close() {
  signal.removeEventListener('abort', abort)
  closing ??= task.destroy().catch(() => {})
  return closing
 }
 function abort() { void close() }
 signal.addEventListener('abort', abort, { once: true })
 try {
  const document = await task.promise
  return { document, close }
 } catch (error) {
  await close()
  signal.throwIfAborted()
  if (error.name === 'PasswordException') throw new Error('Unlock the password-protected PDF, then upload an unprotected copy.')
  throw new Error('This PDF could not be opened. Try saving a new copy of the document.')
 }
}

function encodeCanvas(canvas, type, quality) {
 return new Promise(resolve => canvas.toBlob(resolve, type, quality))
}

async function selectableMenuText(page, signal) {
 const viewport = page.getViewport({ scale: 1 })
 try {
  const { items } = await page.getTextContent()
  signal.throwIfAborted()
  const positioned = items.filter(item => item.str?.trim()).map(item => {
   const transform = Util.transform(viewport.transform, item.transform)
   return {
    text: item.str,
    x: transform[4], y: transform[5], width: item.width, height: item.height,
    complex: transform[0] <= 0 || Math.abs(transform[1]) > Math.abs(transform[0]) * 0.15 || item.dir === 'ttb',
   }
  })
  const text = reconstructMenuText(positioned, viewport.width)
  if (!text) return ''
  const { fnArray, argsArray } = await page.getOperatorList()
  signal.throwIfAborted()
  let transform = [1, 0, 0, 1, 0, 0]
  const stack = []
  let imageArea = 0
  const pageArea = viewport.width * viewport.height
  for (const [index, operation] of fnArray.entries()) {
   if (operation === OPS.save) stack.push(transform)
   else if (operation === OPS.restore) transform = stack.pop() ?? transform
   else if (operation === OPS.paintFormXObjectBegin) {
    stack.push(transform)
    if (argsArray[index]?.[0]) transform = Util.transform(transform, argsArray[index][0])
   } else if (operation === OPS.paintFormXObjectEnd) transform = stack.pop() ?? transform
   else if (operation === OPS.transform) transform = Util.transform(transform, argsArray[index])
   else if ([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject].includes(operation)) {
    const [a, b, c, d] = transform
    const area = Math.abs(a * d - b * c)
    imageArea += area
    if (operation !== OPS.paintImageMaskXObject && area >= pageArea * 0.005 &&
     Math.min(Math.hypot(a, b), Math.hypot(c, d)) >= 24) return ''
   } else if ([OPS.paintInlineImageXObjectGroup, OPS.paintImageXObjectRepeat].includes(operation)) return ''
  }
  return imageArea > pageArea * 0.35 ? '' : text
 } catch {
  signal.throwIfAborted()
  return ''
 }
}

export async function renderMenuPdfPage(pdf, sourceName, pageNumber, signal) {
 const page = await pdf.getPage(pageNumber)
 const canvas = document.createElement('canvas')
 try {
  signal.throwIfAborted()
  const text = await selectableMenuText(page, signal)
  const { width, height } = page.getViewport({ scale: 1 })
  if (!width || !height || !Number.isFinite(width * height)) throw new Error('Invalid page dimensions.')
  const scale = Math.min(3, 3600 / Math.max(width, height), Math.sqrt(10_000_000 / (width * height)))
  const viewport = page.getViewport({ scale })
  canvas.width = Math.ceil(viewport.width)
  canvas.height = Math.ceil(viewport.height)
  const canvasContext = canvas.getContext('2d', { alpha: false })
  if (!canvasContext) throw new Error('This browser could not create a PDF preview.')
  const render = page.render({ canvas, canvasContext, viewport, background: '#fff' })
  const cancel = () => render.cancel()
  signal.addEventListener('abort', cancel, { once: true })
  try {
   await render.promise
  } finally {
   signal.removeEventListener('abort', cancel)
  }
  signal.throwIfAborted()
  let image = await encodeCanvas(canvas, 'image/png')
  if (!image || image.size >= menuImageLimit) image = await encodeCanvas(canvas, 'image/jpeg', 0.94)
  signal.throwIfAborted()
  if (!image) throw new Error('Could not create the page image.')
  const extension = image.type === 'image/png' ? 'png' : 'jpg'
  const file = new File([image], `${sourceName.replace(/\.pdf$/i, '')}-page-${pageNumber}.${extension}`, { type: image.type })
  return { file, text }
 } finally {
  page.cleanup()
  canvas.width = 0
  canvas.height = 0
 }
}
