<script setup>
import { computed, onMounted, onUnmounted, shallowRef } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import CustomerMenu from '../App.vue'
import { useMenuDraft } from '../composables/useMenuDraft'
import { hasPreviewMenu, previewMenu } from '../data/menu-draft'

const embedded = useRoute().query.embedded === '1' && window.parent !== window
const draft = embedded ? shallowRef(null) : useMenuDraft().draft
const menu = computed(() => hasPreviewMenu(draft.value) ? previewMenu(draft.value) : null)

function receive(event) {
 if (event.origin !== window.location.origin || event.source !== window.parent || event.data?.type !== 'dtf:draft') return
 draft.value = event.data.draft
}

onMounted(() => {
 if (!embedded) return
 window.addEventListener('message', receive)
 window.parent.postMessage({ type: 'dtf:preview-ready' }, window.location.origin)
})
onUnmounted(() => { if (embedded) window.removeEventListener('message', receive) })
</script>

<template>
 <aside v-if="!embedded" class="admin-preview-bar">
  <RouterLink :to="{ name: 'admin', query: { step: 'edit' } }">← Back to menu management</RouterLink>
  <span>Local preview · not published</span>
 </aside>
 <CustomerMenu v-if="menu" :menu="menu" preview />
 <p v-else class="admin-preview-empty" role="status">Your digital menu will appear here.</p>
</template>

<style scoped>
.admin-preview-bar {
 display: flex;
 justify-content: space-between;
 align-items: center;
 gap: 12px;
 flex-wrap: wrap;
 padding: 12px 20px;
 background: var(--sage);
 color: var(--green);
 font-size: 14px;
}
.admin-preview-bar a { color: inherit; font-weight: 700; }
.admin-preview-empty {
 display: grid;
 place-items: center;
 min-height: 70vh;
 max-width: 402px;
 margin: 0 auto;
 background: #fff;
 padding: 24px;
 text-align: center;
 color: var(--muted);
}
</style>
