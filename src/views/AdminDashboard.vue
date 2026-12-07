<script setup>
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import AdminFilePicker from '../components/AdminFilePicker.vue'
import AdminMenuEditor from '../components/AdminMenuEditor.vue'
import AdminMenuPages from '../components/AdminMenuPages.vue'
import AdminPublishPanel from '../components/AdminPublishPanel.vue'
import AdminRestaurantFields from '../components/AdminRestaurantFields.vue'
import AppIcon from '../components/AppIcon.vue'
import SuccessAnimation from '../components/SuccessAnimation.vue'
import { useMenuDraft } from '../composables/useMenuDraft'
import { useMenuImageExtraction } from '../composables/useMenuImageExtraction'
import { blankDraft, copyDraft, hasPreviewMenu, validateMenuDraft } from '../data/menu-draft'
import { extractionAvailable, localExtractionNotice, menuFileKind } from '../services/menuExtraction'
import '../assets/admin.css'

const steps = [
 { id: 'upload', name: 'Upload Menu', icon: 'upload' },
 { id: 'edit', name: 'Review & Edit', icon: 'edit' },
 { id: 'publish', name: 'Publish', icon: 'publish' },
]
const route = useRoute()
const router = useRouter()
const step = computed(() => route.query.step === 'preview' ? 'edit' : steps.find(entry => entry.id === route.query.step)?.id ?? 'upload')
const previewLocation = { name: 'admin-preview' }
const embeddedPreviewUrl = router.resolve({ ...previewLocation, query: { embedded: '1' } }).href
const { draft, saveStatus } = useMenuDraft()
const previewAvailable = computed(() => hasPreviewMenu(draft.value))
const previewFrame = ref(null)
const dragging = ref(false)
const upload = shallowRef(null)
const pendingImport = shallowRef(null)
const uploadErrors = ref([])
const selectedFilename = ref('')
const extractionSummary = ref(null)
const {
 sources, pages, batches, adding, extracting, started, pageErrors, pageStatuses, pagesDone, canExtract, activeBatch, extractionError, splitNotice, retrySeconds, cancelled,
 appendFiles, removeFile, moveFile, retryPdf, runExtraction, clearPages, cancelExtraction,
} = useMenuImageExtraction()
const pickerText = computed(() => sources.value.length > 1 ? `${sources.value.length} files selected` : sources.value[0]?.file.name || selectedFilename.value)
const failedBatch = computed(() => batches.value.some(batch => batch.status === 'failed'))
const batchStatus = {
 waiting: 'Waiting', queued: 'Queued', processing: 'Processing', retrying: 'Waiting to retry', complete: 'Complete', failed: 'Failed',
}
let uploadRevision = 0

function batchPages(batch) {
 const last = batch.first + batch.pages.length - 1
 return last === batch.first ? `page ${batch.first}` : `pages ${batch.first}–${last}`
}

function showStep(id) {
 router.replace({ name: 'admin', query: id === 'upload' ? {} : { step: id } })
}

function sendPreview() {
 if (previewAvailable.value) previewFrame.value?.contentWindow?.postMessage({ type: 'dtf:draft', draft: copyDraft(draft.value) }, window.location.origin)
}

function previewReady(event) {
 if (event.origin === window.location.origin && event.source === previewFrame.value?.contentWindow && event.data?.type === 'dtf:preview-ready') sendPreview()
}

function clearUpload() {
 uploadRevision++
 upload.value = null
 pendingImport.value = null
 uploadErrors.value = []
 selectedFilename.value = ''
}

async function selectFiles(files) {
 if (extracting.value || adding.value || !files.length) return
 uploadErrors.value = []
 const sources = files.filter(file => ['pdf', 'image'].includes(menuFileKind(file)))
 const documents = files.filter(file => menuFileKind(file) === 'json')
 const other = files.filter(file => !menuFileKind(file))
 if (other.length) uploadErrors.value = other.map(file => `${file.name}: Choose a JSON, PDF, JPG, PNG, or WEBP file.`)
 if (documents.length > 1) uploadErrors.value.push('Select one JSON menu at a time.')
 if (documents.length === 1) selectJson(documents[0])
 await appendFiles(sources)
}

async function selectJson(file) {
 uploadRevision++
 pendingImport.value = null
 selectedFilename.value = file.name
 const revision = uploadRevision
 upload.value = { name: file.name }
 try {
  const json = JSON.parse(await file.text())
  if (revision !== uploadRevision) return
  const result = validateMenuDraft(json)
  uploadErrors.value.push(...result.errors)
  if (result.draft) pendingImport.value = {
   ...result.draft,
   restaurant: {
    ...result.draft.restaurant,
    name: result.draft.restaurant.name || draft.value.restaurant.name,
    coverImage: json.restaurant && Object.hasOwn(json.restaurant, 'coverImage') ? result.draft.restaurant.coverImage : draft.value.restaurant.coverImage,
   },
  }
 } catch (error) {
  if (revision === uploadRevision) uploadErrors.value.push(error instanceof SyntaxError ? 'This file is not valid JSON. Check the commas, brackets, and quotation marks, then try again.' : error.message || 'This file could not be read. Try selecting it again.')
 }
}

async function generateMenu() {
 extractionSummary.value = null
 const extracted = await runExtraction()
 if (!extracted) return
 extracted.restaurant.coverImage = draft.value.restaurant.coverImage
 extractionSummary.value = {
  pages: pages.value.length,
  categories: extracted.categories.length,
  dishes: extracted.categories.reduce((count, category) => count + category.items.length, 0),
 }
 draft.value = extracted
 showStep('edit')
}

function dropFile(event) {
 dragging.value = false
 selectFiles(Array.from(event.dataTransfer.files))
}

function importDraft() {
 if (!pendingImport.value) return
 const filename = selectedFilename.value
 draft.value = pendingImport.value
 clearUpload()
 clearPages()
 selectedFilename.value = filename
 showStep('edit')
}

function restart() {
 if (!window.confirm('Clear this draft, including restaurant details, dishes, and uploaded files? Existing local menu links will not change.')) return
 draft.value = blankDraft()
 clearUpload()
 clearPages()
 extractionSummary.value = null
 showStep('upload')
}

watch(draft, sendPreview, { deep: true, flush: 'post' })
watch(pages, () => { extractionSummary.value = null })
onMounted(() => window.addEventListener('message', previewReady))
onUnmounted(() => {
 window.removeEventListener('message', previewReady)
 clearUpload()
})
</script>

<template>
 <main class="admin-dashboard">
  <header class="admin-header">
   <div>
    <p class="admin-eyebrow">Restaurant workspace</p>
    <h1>Menu management</h1>
   </div>
  </header>
  <nav class="admin-workflow" aria-label="Menu management steps">
   <ol>
    <li v-for="entry in steps" :key="entry.id">
     <RouterLink :to="{ name: 'admin', query: entry.id === 'upload' ? {} : { step: entry.id } }" :aria-current="entry.id === step ? 'step' : undefined">
      <AppIcon :name="entry.icon" />{{ entry.name }}
     </RouterLink>
    </li>
   </ol>
  </nav>
  <div v-if="draft" class="admin-split">
   <section class="admin-panel admin-stage" aria-label="Menu management">
    <p v-if="saveStatus.startsWith('Could not') || saveStatus.startsWith('Local storage unavailable')" class="admin-error" role="alert">{{ saveStatus }}</p>
    <template v-if="step === 'upload'">
     <h2 class="admin-section-title"><AppIcon name="upload" />Upload a menu</h2>
     <div class="admin-dropzone" :class="{ 'is-dragging': dragging }" @dragover.prevent="dragging = true" @dragleave="dragging = false" @drop.prevent="dropFile">
      <strong>Drop your menu files here</strong>
      <span>JSON, PDF, JPG, PNG, or WEBP</span>
      <AdminFilePicker :filename="pickerText" multiple :disabled="adding || extracting" accept=".json,.pdf,.jpg,.jpeg,.png,.webp,application/json,application/pdf,image/jpeg,image/png,image/webp" @select="selectFiles" />
     </div>
     <div v-if="upload" class="admin-upload">
      <div class="admin-row"><strong>{{ upload.name }}</strong><button type="button" class="admin-text-button" @click="clearUpload">Clear file</button></div>
      <template v-if="pendingImport">
       <p class="admin-notice">Menu validated: {{ pendingImport.categories.length }} categories. Importing will replace the categories and dishes in your current draft.</p>
       <button type="button" class="primary-button" :disabled="extracting" @click="importDraft">Import and replace draft</button>
      </template>
     </div>
     <div v-if="uploadErrors.length || pageErrors.length" class="admin-error" role="alert"><strong>Some files could not be loaded</strong><ul><li v-for="(error, index) in [...uploadErrors, ...pageErrors]" :key="index">{{ error }}</li></ul></div>
     <section v-if="sources.length || adding" class="admin-upload" aria-label="Selected menu files">
      <div class="admin-row"><h3>Menu files</h3><button type="button" class="admin-text-button" :disabled="adding || extracting" @click="clearPages">Clear files</button></div>
      <p v-if="adding" role="status">Preparing selected files…</p>
      <AdminMenuPages :sources="sources" :statuses="pageStatuses" editable :disabled="adding || extracting" @remove="removeFile" @move="moveFile" @retry="retryPdf" />
      <p v-if="!adding && !canExtract" class="admin-notice">Retry or remove any file with missing previews before generating the menu.</p>
      <div v-if="activeBatch" class="admin-extraction-status" role="status">
       <span v-if="activeBatch.status === 'processing'" class="admin-spinner" aria-hidden="true"></span>
       {{ activeBatch.status === 'retrying' ? 'Waiting to retry' : activeBatch.status === 'queued' ? 'Waiting to process' : 'Processing' }} {{ batchPages(activeBatch) }} of {{ pages.length }}.
      </div>
      <ol v-if="started && batches.length" class="admin-batch-list" aria-label="Extraction batches">
       <li v-for="batch in batches" :key="batch.first" :data-status="batch.status">
        <div class="admin-row"><span>{{ batchPages(batch) }} · {{ batch.method === 'text' ? 'PDF text' : 'Vision' }}</span><strong>{{ batchStatus[batch.status] }}</strong></div>
        <p v-if="batch.error" class="admin-error" :role="batch.status === 'failed' ? 'alert' : undefined">{{ batch.error }}</p>
       </li>
      </ol>
      <p v-if="splitNotice" role="status">{{ splitNotice }}</p>
      <p v-if="started" role="status">{{ pagesDone }} of {{ pages.length }} pages extracted.</p>
      <p v-if="retrySeconds" class="admin-notice">Next request in {{ retrySeconds }} seconds.</p>
      <p v-if="extractionError" class="admin-error" role="alert">{{ extractionError }}</p>
      <div>
       <button v-if="extracting" type="button" class="admin-secondary" @click="cancelExtraction">Cancel extraction</button>
       <button v-else type="button" class="primary-button" :disabled="!extractionAvailable || !canExtract || adding" @click="generateMenu">{{ failedBatch ? 'Retry failed batch' : cancelled ? 'Resume extraction' : 'Generate' }}</button>
      </div>
      <p v-if="!extractionAvailable" class="admin-notice">{{ localExtractionNotice }}</p>
     </section>
     <h2 class="admin-section-title"><AppIcon name="restaurant" />Restaurant information</h2>
     <AdminRestaurantFields :draft="draft" />
     <div class="admin-actions">
      <button type="button" class="primary-button" @click="showStep('edit')">Review & edit</button>
      <button type="button" class="admin-secondary" @click="restart">Restart</button>
     </div>
    </template>
    <template v-else-if="step === 'edit'">
     <h2>Review & edit</h2>
     <AdminMenuEditor :draft="draft" />
     <div class="admin-actions"><button type="button" class="primary-button" @click="showStep('publish')">Continue to publish</button></div>
    </template>
    <AdminPublishPanel v-else :draft="draft" @link-created="draft.localMenuId = $event" />
   </section>

   <aside class="admin-panel admin-live-preview" aria-label="Live preview">
    <div class="admin-row">
     <h2>Live mobile preview</h2>
     <RouterLink v-if="previewAvailable" :to="previewLocation" class="admin-secondary">Open full preview</RouterLink>
     <button v-else type="button" class="admin-secondary" disabled>Open full preview</button>
    </div>
    <div v-if="step === 'edit' && extractionSummary" class="admin-extraction-status" role="status">
     <SuccessAnimation />
     <div>
      <strong>Your digital menu is ready!</strong>
      <p>{{ extractionSummary.pages }} {{ extractionSummary.pages === 1 ? 'page' : 'pages' }} · {{ extractionSummary.categories }} {{ extractionSummary.categories === 1 ? 'category' : 'categories' }} · {{ extractionSummary.dishes }} {{ extractionSummary.dishes === 1 ? 'dish' : 'dishes' }}</p>
     </div>
    </div>
    <div class="admin-phone">
     <div class="admin-phone-screen">
      <div class="admin-phone-top" aria-hidden="true"><span></span></div>
      <iframe v-if="previewAvailable" ref="previewFrame" :src="embeddedPreviewUrl" title="Live mobile menu preview" @load="sendPreview"></iframe>
      <p v-else class="admin-phone-empty">Your digital menu will appear here.</p>
      <div class="admin-phone-bottom" aria-hidden="true"><span></span></div>
     </div>
    </div>
    <p class="admin-muted">Interactive preview · not published</p>
   </aside>
  </div>
  <p v-else class="admin-panel" role="status">Loading your local draft…</p>
 </main>
</template>
