<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { categories as customerCategories } from '../data/prototype-menu'
import { searchCategories } from '../data/search-menu'
import HeroSection from '../components/HeroSection.vue'
import MenuSearch from '../components/MenuSearch.vue'
import CategoryNav from '../components/CategoryNav.vue'
import MenuSection from '../components/MenuSection.vue'

defineEmits(['feedback'])
const props = defineProps({ menu: Object })
const categories = computed(() => props.menu?.categories ?? customerCategories)
const query = ref('')
const filters = ref([])
const visibleCategories = computed(() => searchCategories(categories.value, query.value, filters.value))
const resultCount = computed(() => visibleCategories.value.reduce((total, category) => total + category.items.length, 0))
const active = ref(categories.value[0]?.id)
let frame = 0
let scrollTarget = null
let scrollIdleTimer
const scrollKeys = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '])

function stickyBarHeight() {
 return document.querySelector('.category-navigation')?.offsetHeight ?? 0
}
function findSection(id) {
 return document.querySelector(`.menu-section#${CSS.escape(id)}`)
}
function update() {
 cancelAnimationFrame(frame)
 frame = requestAnimationFrame(() => {
  if (scrollTarget !== null) return
  const visible = visibleCategories.value
  const threshold = stickyBarHeight() + 8
  let current = visible[0]?.id
  for (const category of visible) {
   if (findSection(category.id)?.getBoundingClientRect().top <= threshold) current = category.id
  }
  if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 3) current = visible.at(-1)?.id
  active.value = current
 })
}
function releaseScrollTarget() {
 if (scrollTarget === null) return
 scrollTarget = null
 clearTimeout(scrollIdleTimer)
 update()
}
function handleScroll() {
 if (scrollTarget === null) {
  update()
  return
 }
 clearTimeout(scrollIdleTimer)
 scrollIdleTimer = setTimeout(releaseScrollTarget, 160)
}
function handleScrollKey(event) {
 if (!scrollKeys.has(event.key) || event.target.closest?.('input, textarea, select, [contenteditable]')) return
 if (event.key === ' ' && event.target.closest?.('button')) return
 releaseScrollTarget()
}
function select(id) {
 const section = findSection(id)
 if (!section) return
 active.value = id
 scrollTarget = id
 clearTimeout(scrollIdleTimer)
 scrollIdleTimer = setTimeout(releaseScrollTarget, 750)
 window.scrollTo({
  top: window.scrollY + section.getBoundingClientRect().top - stickyBarHeight(),
  behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
 })
}
function scrollToTop() {
 releaseScrollTarget()
 document.querySelector('h1')?.focus({ preventScroll: true })
 window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
}
watch(visibleCategories, () => {
 releaseScrollTarget()
 update()
}, { flush: 'post' })
onMounted(() => {
 window.addEventListener('scroll', handleScroll, { passive: true })
 window.addEventListener('wheel', releaseScrollTarget, { passive: true })
 window.addEventListener('touchmove', releaseScrollTarget, { passive: true })
 window.addEventListener('keydown', handleScrollKey)
 window.addEventListener('resize', update)
 update()
})
onUnmounted(() => {
 window.removeEventListener('scroll', handleScroll)
 window.removeEventListener('wheel', releaseScrollTarget)
 window.removeEventListener('touchmove', releaseScrollTarget)
 window.removeEventListener('keydown', handleScrollKey)
 window.removeEventListener('resize', update)
 clearTimeout(scrollIdleTimer)
 cancelAnimationFrame(frame)
})
</script>

<template>
 <HeroSection v-if="!menu || menu.restaurant.coverImage" :cover-image="menu?.restaurant.coverImage" :restaurant-name="menu?.restaurant.name" />
 <MenuSearch v-model="query" v-model:filters="filters" />
 <p v-if="query.trim() || filters.length" class="search-summary" role="status">{{ resultCount }} {{ resultCount === 1 ? 'dish' : 'dishes' }} found</p>
 <CategoryNav v-if="visibleCategories.length" :categories="visibleCategories" :active="active" @select="select" @top="scrollToTop" />
 <MenuSection v-for="category in visibleCategories" :key="category.id" :category="category" :index="categories.findIndex(item => item.id === category.id)" @feedback="$emit('feedback', $event)" />
 <div v-if="!categories.length" class="empty-state search-empty">
  <h2>No categories yet</h2>
 </div>
 <div v-else-if="!visibleCategories.length" class="empty-state search-empty">
  <h2>No dishes found</h2>
  <p>Try a different search or clear your ingredient filters.</p>
  <button class="primary-button" @click="query = ''; filters = []">Clear search & filters</button>
 </div>
 <footer class="menu-footer">Made to share. Made with care.<small v-if="!menu">UX prototype · Sample prices in USD</small></footer>
</template>
