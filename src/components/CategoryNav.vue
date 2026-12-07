<script setup>
import { watch, ref, nextTick, onMounted, onUnmounted } from 'vue'
import AppIcon from './AppIcon.vue'

const props = defineProps({ categories: Array, active: String })
const emit = defineEmits(['select', 'top'])
const root = ref(null)
const nav = ref(null)
const toggle = ref(null)
const expanded = ref(false)
let resizeObserver

function centerActive(behavior = 'smooth') {
 const strip = nav.value
 const buttons = strip?.querySelectorAll('button')
 if (!buttons?.length) return
 // End spacing lets even the first and last category sit exactly in the center.
 strip.style.paddingLeft = `${Math.max(0, (strip.clientWidth - buttons[0].offsetWidth) / 2)}px`
 strip.style.paddingRight = `${Math.max(0, (strip.clientWidth - buttons[buttons.length - 1].offsetWidth) / 2)}px`
 const button = strip.querySelector('[aria-current="true"]')
 if (!button) return
 const stripRect = strip.getBoundingClientRect()
 const buttonRect = button.getBoundingClientRect()
 const left = strip.scrollLeft + buttonRect.left - stripRect.left - (strip.clientWidth - buttonRect.width) / 2
 if (Math.abs(left - strip.scrollLeft) < 1) return
 strip.scrollTo({ left, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : behavior })
}
function select(id) {
 expanded.value = false
 emit('select', id)
}
function scrollToTop() {
 expanded.value = false
 emit('top')
}
async function toggleCategories() {
 expanded.value = !expanded.value
 if (expanded.value) {
  await nextTick()
  root.value?.querySelector('.category-dropdown [aria-current="true"]')?.focus()
 }
}
function closeAndFocus() {
 if (!expanded.value) return
 expanded.value = false
 toggle.value?.focus()
}
function closeOutside(event) {
 if (!root.value?.contains(event.target)) expanded.value = false
}
watch([() => props.active, () => props.categories], () => centerActive(), { flush: 'post' })
onMounted(() => {
 centerActive('instant')
 resizeObserver = new ResizeObserver(() => centerActive('instant'))
 resizeObserver.observe(nav.value)
 document.addEventListener('pointerdown', closeOutside)
})
onUnmounted(() => {
 resizeObserver?.disconnect()
 document.removeEventListener('pointerdown', closeOutside)
})
</script>

<template>
 <nav ref="root" class="category-navigation" aria-label="Menu categories" @keydown.esc="closeAndFocus">
  <div class="category-bar">
   <div ref="nav" class="category-nav">
    <button v-for="category in categories" :key="category.id" :aria-current="active === category.id" :data-label="category.name" @click="select(category.id)"><span>{{ category.name }}</span></button>
   </div>
   <button ref="toggle" class="category-toggle" :aria-expanded="expanded" aria-controls="all-categories" :aria-label="expanded ? 'Close all categories' : 'Show all categories'" @click="toggleCategories">
    <AppIcon name="chevron-down" :class="{ rotated: expanded }" />
   </button>
   <button type="button" class="category-to-top" aria-label="To the top" @click="scrollToTop">
    <AppIcon name="arrow-up" />
    <span class="category-top-hint" aria-hidden="true">To the top</span>
   </button>
  </div>
  <div v-if="expanded" id="all-categories" class="category-dropdown">
   <p>All categories</p>
   <div class="category-options">
    <button v-for="category in categories" :key="category.id" :aria-current="active === category.id" :data-label="category.name" @click="select(category.id); toggle?.focus({ preventScroll: true })"><span>{{ category.name }}</span></button>
   </div>
  </div>
 </nav>
</template>
