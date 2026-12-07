<script setup>
import { computed, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import CustomerMenu from '../App.vue'
import { previewMenu } from '../data/menu-draft'
import { readLocalMenu } from '../services/menuStorage'

const route = useRoute()
const draft = shallowRef(null)
const status = shallowRef('')
const menu = computed(() => draft.value ? previewMenu(draft.value) : null)

watch(() => route.params.id, async (id, previous, onCleanup) => {
 let current = true
 onCleanup(() => { current = false })
 draft.value = null
 status.value = 'Loading local menu…'
 try {
  const saved = await readLocalMenu(id)
  if (!current) return
  draft.value = saved ?? null
  status.value = saved ? '' : 'This menu is not available in this browser. Local prototype links only work where they were generated.'
 } catch {
  if (current) status.value = 'This browser could not access local menu storage.'
 }
}, { immediate: true })
</script>

<template>
 <aside class="local-menu-banner">Local menu prototype · only available in this browser</aside>
 <CustomerMenu v-if="menu" :key="route.params.id" :menu="menu" preview />
 <p v-else class="local-menu-banner" role="status">{{ status }}</p>
</template>

<style scoped>
.local-menu-banner {
 margin: 0 auto;
 max-width: 402px;
 padding: 10px 16px;
 color: var(--green);
 background: var(--sage);
 text-align: center;
 font-size: 14px;
}
</style>
