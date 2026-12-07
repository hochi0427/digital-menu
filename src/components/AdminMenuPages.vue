<script setup>
import { computed } from 'vue'

const props = defineProps({ sources: Array, statuses: Map, editable: Boolean, disabled: Boolean })
defineEmits(['remove', 'move', 'retry'])
const pageNumbers = computed(() => new Map(props.sources.flatMap(source => source.pages).map((page, index) => [page.id, index + 1])))
const statusLabels = { waiting: 'Waiting to extract', queued: 'Queued', processing: 'Extracting', retrying: 'Waiting to retry', failed: 'Extraction failed', complete: 'Extracted' }

function fileStatus(source) {
 if (source.rendering) {
  if (!source.pages.length) return 'Reading PDF…'
  const ready = source.pages.filter(page => page.status === 'ready').length
  return `Rendering PDF · ${ready} of ${source.pageCount} pages ready`
 }
 if (source.error || source.pages.some(page => page.status === 'failed')) return 'Needs attention'
 if (source.pages.every(page => props.statuses?.get(page.id) === 'complete')) return 'Extracted'
 if (source.pages.some(page => props.statuses?.get(page.id) === 'retrying')) return 'Waiting to retry'
 if (source.pages.some(page => props.statuses?.get(page.id) === 'queued')) return 'Queued'
 if (source.pages.some(page => props.statuses?.get(page.id) === 'processing')) return 'Extracting'
 if (source.pages.some(page => props.statuses?.get(page.id) === 'failed')) return 'Extraction failed'
 return 'Ready to extract'
}

function pageStatus(page) {
 if (page.status === 'rendering') return 'Rendering…'
 if (page.status === 'failed') return 'Rendering failed'
 if (page.status === 'waiting') return 'Waiting to render'
 return statusLabels[props.statuses?.get(page.id)] ?? 'Ready'
}
</script>

<template>
 <ol class="admin-page-list" aria-label="Menu files in extraction order">
  <li v-for="(source, index) in sources" :key="source.id" class="admin-menu-source">
   <div class="admin-row">
    <div class="admin-page-label">
     <strong>{{ source.file.name }}</strong>
     <span :class="{ 'admin-notice': source.error || source.pages.some(page => page.status === 'failed' || ['failed', 'retrying'].includes(statuses?.get(page.id))) }">{{ source.pageCount === null ? 'Page count unavailable' : `${source.pageCount} ${source.pageCount === 1 ? 'page' : 'pages'}` }} · {{ fileStatus(source) }}</span>
    </div>
    <div v-if="editable" class="admin-actions admin-page-actions">
     <button type="button" class="admin-secondary" :disabled="disabled || index === 0" :aria-label="`Move file ${index + 1} up`" @click="$emit('move', index, -1)">Move up</button>
     <button type="button" class="admin-secondary" :disabled="disabled || index === sources.length - 1" :aria-label="`Move file ${index + 1} down`" @click="$emit('move', index, 1)">Move down</button>
     <button type="button" class="admin-text-button admin-danger" :disabled="disabled" :aria-label="`Remove file ${index + 1}`" @click="$emit('remove', index)">Remove</button>
    </div>
   </div>
   <div v-if="source.error">
    <p class="admin-error" role="alert">{{ source.error }}</p>
    <button v-if="editable" type="button" class="admin-secondary" :disabled="disabled" @click="$emit('retry', source)">Retry PDF</button>
   </div>
   <ol v-if="source.pages.length" class="admin-page-list" :aria-label="`Pages from ${source.file.name}`">
    <li v-for="page in source.pages" :key="page.id" class="admin-page">
     <a v-if="page.url" :href="page.url" target="_blank" rel="noopener noreferrer" :aria-label="`Enlarge page ${pageNumbers.get(page.id)} from ${source.file.name} (opens in a new tab)`">
      <img :src="page.url" alt="" loading="lazy" width="56" height="62" />
     </a>
     <div class="admin-page-label">
      <strong>Page {{ pageNumbers.get(page.id) }}</strong>
      <span :class="{ 'admin-notice': page.status === 'failed' || ['failed', 'retrying'].includes(statuses?.get(page.id)) }">{{ source.kind === 'pdf' ? `PDF page ${page.number} · ` : '' }}{{ pageStatus(page) }}</span>
      <p v-if="page.error" class="admin-error" role="alert">{{ page.error }}</p>
     </div>
     <button v-if="editable && page.status === 'failed'" type="button" class="admin-secondary" :disabled="disabled" @click="$emit('retry', source, page.id)">Retry page</button>
    </li>
   </ol>
  </li>
 </ol>
</template>
