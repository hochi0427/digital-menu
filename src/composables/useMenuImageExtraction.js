import { computed, onUnmounted, reactive, ref, shallowRef } from 'vue'
import { newMenuId, validateMenuDraft } from '../data/menu-draft'
import { makeMenuBatches, mergeMenuPages } from '../data/menuBatch'
import { extractMenuBatch, menuFileKind, prepareMenuImage, splitMenuImage, splitMenuText } from '../services/menuExtraction'
import { createMenuReference } from '../services/menuFiles'

const maxPages = 30
const maxOriginalSize = 25 * 1024 * 1024
const maxSplitDepth = 3
const incompleteCodes = ['output_truncated', 'invalid_model_output']

export function useMenuImageExtraction() {
 const sources = shallowRef([])
 const pages = computed(() => sources.value.flatMap(source => source.pages))
 const batches = ref([])
 const adding = ref(false)
 const extracting = ref(false)
 const started = ref(false)
 const pageErrors = ref([])
 const extractionError = ref('')
 const splitNotice = ref('')
 const retrySeconds = ref(0)
 const cancelled = ref(false)
 const activeBatch = computed(() => batches.value.find(batch => ['processing', 'queued', 'retrying'].includes(batch.status)))
 const pagesDone = computed(() => batches.value.reduce((count, batch) => count + (batch.status === 'complete' ? batch.pages.length : 0), 0))
 const canExtract = computed(() => pages.value.length > 0 && sources.value.every(source =>
  !source.error && source.pages.length && source.pages.every(page => page.status === 'ready')))
 const pageStatuses = computed(() => started.value
  ? new Map(batches.value.flatMap(batch => batch.pages.map(page => [page.id, batch.status])))
  : new Map())
 const completed = new Map()
 const prepared = new Map()
 let controller
 let renderingController
 const sectionCaches = new Map()
 let revision = 0

 function replan() {
  batches.value = makeMenuBatches(pages.value, completed)
  extractionError.value = ''
  splitNotice.value = ''
 }

 async function renderPdf(source, signal, pageId) {
  source.error = ''
  source.rendering = true
  let opened
  try {
   const { openMenuPdf, renderMenuPdfPage } = await import('../services/menuPdf')
   signal.throwIfAborted()
   opened = await openMenuPdf(source.file, signal)
   const { document: pdf } = opened
   signal.throwIfAborted()
   source.pageCount = pdf.numPages
   if (!source.pages.length) {
    if (!pdf.numPages) throw new Error('No pages were found in this PDF.')
    if (pages.value.length + pdf.numPages > maxPages) {
     throw new Error(`This PDF would exceed the ${maxPages}-page limit. Remove other files or split the PDF, then try again.`)
    }
    source.pages = Array.from({ length: pdf.numPages }, (_, index) => ({
     id: newMenuId('page'), number: index + 1, status: 'waiting', error: '', url: '', file: null,
    }))
   }
   for (const page of source.pages) {
    signal.throwIfAborted()
    if (page.status === 'ready' || (pageId && page.id !== pageId)) continue
    page.status = 'rendering'
    page.error = ''
    try {
     const { file, text } = await renderMenuPdfPage(pdf, source.file.name, page.number, signal)
     signal.throwIfAborted()
     page.file = file
     page.text = text
     page.url = URL.createObjectURL(file)
     page.status = 'ready'
    } catch (error) {
     if (signal.aborted) return
     page.status = 'failed'
     page.error = error.message || 'This page could not be rendered.'
    }
   }
  } catch (error) {
   if (!signal.aborted) source.error = error.message || 'This PDF could not be prepared.'
  } finally {
   await opened?.close()
   source.rendering = false
  }
 }

 function startRendering() {
  adding.value = true
  renderingController = new AbortController()
  return renderingController.signal
 }

 function finishRendering(signal) {
  if (signal.aborted) return
  renderingController = null
  adding.value = false
  replan()
 }

 async function appendFiles(files) {
  if (!files.length || adding.value || extracting.value) return
  const signal = startRendering()
  pageErrors.value = []
  try {
   for (const file of files) {
    if (signal.aborted) return
    if (sources.value.length >= maxPages || pages.value.length >= maxPages) {
     pageErrors.value.push(`You can select up to ${maxPages} pages at a time. Remaining files were not added.`)
     break
    }
    try {
     if (file.size > maxOriginalSize) throw new Error('Choose an original file no larger than 25 MB.')
     const kind = menuFileKind(file)
     const source = reactive({ id: newMenuId('file'), file, kind, pageCount: kind === 'image' ? 1 : null, pages: [], error: '', rendering: false })
     if (kind === 'pdf') {
      sources.value = [...sources.value, source]
      await renderPdf(source, signal)
     } else {
      const url = await createMenuReference(file)
      if (signal.aborted) { URL.revokeObjectURL(url); return }
      source.pages = [{ id: newMenuId('page'), file, url, number: 1, status: 'ready' }]
      sources.value = [...sources.value, source]
     }
    } catch (error) {
     if (!signal.aborted) pageErrors.value.push(`${file.name}: ${error.message}`)
    }
   }
  } finally {
   finishRendering(signal)
  }
 }

 async function retryPdf(source, pageId) {
  if (adding.value || extracting.value) return
  const signal = startRendering()
  try { await renderPdf(source, signal, pageId) }
  finally { finishRendering(signal) }
 }

 function removeFile(index) {
  if (adding.value || extracting.value) return
  const source = sources.value[index]
  if (!source) return
  for (const page of source.pages) {
   if (page.url) URL.revokeObjectURL(page.url)
   completed.delete(page.id)
   prepared.delete(page.id)
   sectionCaches.delete(page.id)
  }
  sources.value = sources.value.filter(entry => entry.id !== source.id)
  replan()
 }

 function moveFile(index, direction) {
  if (adding.value || extracting.value) return
  const next = index + direction
  if (next < 0 || next >= sources.value.length) return
  const ordered = [...sources.value]
  const [source] = ordered.splice(index, 1)
  ordered.splice(next, 0, source)
  sources.value = ordered
  replan()
 }

 function cancelExtraction() {
  if (!controller) return
  cancelled.value = true
  controller.abort()
 }

 async function extractPage(batch, signal) {
  const page = batch.pages[0]
  if (!sectionCaches.has(page.id)) sectionCaches.set(page.id, new Map())
  const cache = sectionCaches.get(page.id)
  const method = batch.method
  let source = page.text
  if (method === 'vision') {
   if (!prepared.has(page.id)) prepared.set(page.id, await prepareMenuImage(page.file, signal))
   source = prepared.get(page.id)
  }
  async function extractSection(input, key, depth) {
   signal.throwIfAborted()
   let entry = cache.get(key)
   if (entry?.menu) return [entry.menu]
   if (!entry) {
    entry = {}
    cache.set(key, entry)
   }
   if (!entry.children) {
    let lastError
    for (const extended of [false, true]) {
     try {
      batch.status = 'processing'
      batch.error = ''
      const [result] = await extractMenuBatch(method === 'vision' ? [input] : [], {
       signal, text: method === 'text' ? input : '', extended, sectionDepth: depth,
       onState(state) {
        batch.status = state.status === 'waiting' ? (state.retrying ? 'retrying' : 'queued') : 'processing'
        batch.error = state.reason ?? ''
        retrySeconds.value = state.retryAfter ?? 0
       },
      })
      const { draft, errors } = validateMenuDraft(result, { allowIncomplete: true })
      if (!draft) throw Object.assign(new Error(errors[0] || 'The page returned invalid menu data.'), { code: 'invalid_model_output' })
      entry.menu = draft
      return [draft]
     } catch (error) {
      signal.throwIfAborted()
      lastError = error
      if (!incompleteCodes.includes(error.code)) break
     }
    }
    if (![...incompleteCodes, 'request_token_budget'].includes(lastError.code) || depth >= maxSplitDepth) throw lastError
    entry.children = method === 'text' ? splitMenuText(input) : await splitMenuImage(input, signal)
    if (entry.children.length < 2) {
     delete entry.children
     throw lastError
    }
    splitNotice.value = `Page ${batch.first} was split into smaller sections. Check dishes near the section boundaries.`
   }
   const results = []
   for (const [index, child] of entry.children.entries()) results.push(...await extractSection(child, `${key}:${index}`, depth + 1))
   return results
  }
  const sections = await extractSection(source, method, 0)
  if (sections.length === 1) return sections[0]
  const merged = mergeMenuPages(sections, 'section')
  merged.reviewNotes.push('This page was extracted in sections. Check for duplicate or incomplete dishes at section boundaries.')
  return merged
 }

 async function runExtraction() {
  if (!canExtract.value || adding.value || extracting.value || retrySeconds.value) return
  const current = revision
  controller = new AbortController()
  const signal = controller.signal
  extracting.value = true
  cancelled.value = false
  started.value = true
  extractionError.value = ''
  try {
   for (let index = 0; index < batches.value.length; index++) {
    const batch = batches.value[index]
    if (batch.status === 'complete') continue
    while (true) {
     signal.throwIfAborted()
     batch.status = 'processing'
     batch.error = ''
     retrySeconds.value = 0
     try {
      const result = await extractPage(batch, signal)
      signal.throwIfAborted()
      if (batch.method === 'text' && !result.categories.some(category => category.items.some(item => item.name))) {
       throw Object.assign(new Error('No dishes were identified from the PDF text.'), { code: 'vision_fallback' })
      }
      completed.set(batch.pages[0].id, result)
      batch.status = 'complete'
      batch.error = ''
      retrySeconds.value = 0
      break
     } catch (error) {
      if (current !== revision || signal.aborted) throw error
      const incomplete = incompleteCodes.includes(error.code)
      if (batch.method === 'text' && (incomplete || ['vision_fallback', 'request_token_budget'].includes(error.code))) {
       batch.method = 'vision'
       splitNotice.value = `Page ${batch.first} needs a visual check. Switching from PDF text to Vision.`
       continue
      }
      batch.status = 'failed'
      batch.error = incomplete ? `${error.message} Try uploading smaller sections of this page.`
       : error.message || 'Could not read this batch. Please retry.'
      return
     }
    }
   }
   if (current !== revision) return
   const menu = mergeMenuPages(pages.value.map(page => completed.get(page.id)))
   if (!menu.categories.some(category => category.items.some(item => item.name))) {
    extractionError.value = 'No readable dish names were found. Replace or add clearer images, then try again.'
    return
   }
   return menu
  } catch (error) {
   if (current === revision && !signal.aborted) extractionError.value = error.message || 'Extraction stopped unexpectedly.'
  } finally {
   if (current === revision) {
    if (signal.aborted && activeBatch.value) {
     activeBatch.value.status = 'waiting'
     activeBatch.value.error = ''
    }
    retrySeconds.value = 0
    extracting.value = false
    controller = null
   }
  }
 }

 function clearPages() {
  revision++
  controller?.abort()
  renderingController?.abort()
  controller = null
  renderingController = null
  for (const page of pages.value) if (page.url) URL.revokeObjectURL(page.url)
  completed.clear()
  sectionCaches.clear()
  prepared.clear()
  sources.value = []
  pageErrors.value = []
  adding.value = false
  extracting.value = false
  started.value = false
  retrySeconds.value = 0
  cancelled.value = false
  replan()
 }

 onUnmounted(clearPages)

 return {
  sources, pages, batches, adding, extracting, started, pageErrors, pageStatuses, pagesDone, canExtract, activeBatch, extractionError, splitNotice, retrySeconds, cancelled,
  appendFiles, removeFile, moveFile, retryPdf, runExtraction, clearPages, cancelExtraction,
 }
}
