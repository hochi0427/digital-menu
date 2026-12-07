<script setup>
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import QRCode from 'qrcode'
import { hasPreviewMenu, newMenuId, validateMenuDraft } from '../data/menu-draft'
import { saveLocalMenu } from '../services/menuStorage'

const props = defineProps({ draft: { type: Object, required: true } })
const emit = defineEmits(['link-created'])
const router = useRouter()
const result = computed(() => validateMenuDraft(props.draft, { readyToExport: true }))
const canPublish = computed(() => hasPreviewMenu(props.draft) && Boolean(result.value.draft))
const localUrl = computed(() => props.draft.localMenuId
 ? new URL(router.resolve({ name: 'local-menu', params: { id: props.draft.localMenuId } }).href, window.location.origin).href
 : '')
const linkInput = ref(null)
const linkStatus = ref('')
const error = ref('')
const busy = ref('')
const qrImage = ref('')
const qrUrl = ref('')

watch(localUrl, () => {
 qrImage.value = ''
 qrUrl.value = ''
})

function resetFeedback() {
 error.value = ''
 linkStatus.value = ''
}

async function generateLink() {
 if (!canPublish.value || busy.value) return
 const id = newMenuId('menu')
 const menu = result.value.draft
 busy.value = 'link'
 resetFeedback()
 try {
  await saveLocalMenu(id, menu)
  emit('link-created', id)
  linkStatus.value = 'Local menu link generated.'
 } catch (problem) {
  error.value = problem?.message || 'Could not save a local menu link in this browser.'
 } finally {
  busy.value = ''
 }
}

async function copyLink() {
 if (!canPublish.value || !localUrl.value) return
 resetFeedback()
 try {
  await navigator.clipboard.writeText(localUrl.value)
  linkStatus.value = 'Link copied!'
 } catch {
  linkInput.value?.focus()
  linkInput.value?.select()
  linkStatus.value = 'Link selected. Copy it using your keyboard or browser menu.'
 }
}

async function generateQrCode() {
 if (!canPublish.value || !localUrl.value || busy.value) return
 const url = localUrl.value
 busy.value = 'qr'
 resetFeedback()
 try {
  const image = await QRCode.toDataURL(url, { width: 1024, margin: 4, errorCorrectionLevel: 'M' })
  if (localUrl.value !== url) return
  qrImage.value = image
  qrUrl.value = url
  linkStatus.value = 'QR code ready to download.'
 } catch {
  error.value = 'Could not generate the QR code. Please try again.'
 } finally {
  busy.value = ''
 }
}

</script>

<template>
 <h2>Publish</h2>
 <details v-if="result.errors.length" class="admin-disclosure admin-notice">
  <summary>Menu requirements ({{ result.errors.length }})</summary>
  <ul><li v-for="(problem, index) in result.errors" :key="index">{{ problem }}</li></ul>
 </details>
 <section class="admin-publish-action" aria-label="Menu link">
  <div class="admin-row">
   <h3>Menu link</h3>
   <button type="button" class="primary-button" :disabled="!canPublish || !!busy" @click="generateLink">{{ busy === 'link' ? 'Generating…' : 'Generate Menu Link' }}</button>
  </div>
  <template v-if="localUrl && canPublish">
   <div class="admin-fields">
    <label>Local menu URL<input ref="linkInput" type="url" :value="localUrl" readonly /></label>
   </div>
   <div class="admin-actions">
    <button type="button" class="admin-secondary" @click="copyLink">Copy Link</button>
    <a :href="localUrl" target="_blank" rel="noopener noreferrer">Open local link</a>
   </div>
   <p class="admin-notice">This link and its QR code work only in this browser.</p>
   <p class="admin-muted">Generate a new link after editing to capture the latest menu.</p>
  </template>
 </section>
 <section class="admin-publish-action" aria-label="QR code">
  <div class="admin-row">
   <h3>QR code</h3>
   <button type="button" class="primary-button" :disabled="!canPublish || !localUrl || !!busy" @click="generateQrCode">{{ busy === 'qr' ? 'Generating…' : 'Generate QR Code' }}</button>
  </div>
  <p v-if="!localUrl && canPublish" class="admin-notice">Generate a menu link first.</p>
  <template v-if="qrImage && qrUrl === localUrl && canPublish">
   <img class="admin-qr-image" :src="qrImage" alt="QR code for the local menu link" width="224" height="224" />
   <div><a :href="qrImage" download="local-menu-qr.png" class="admin-secondary">Download QR Code</a></div>
   <p class="admin-muted">1024 × 1024 PNG with a clear print margin.</p>
  </template>
 </section>
 <p v-if="error" class="admin-error" role="alert">{{ error }}</p>
 <p class="admin-feedback" role="status">{{ linkStatus }}</p>
</template>
