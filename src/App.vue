<script setup>
import { ref, nextTick, onUnmounted, watch } from 'vue'
import AppHeader from './components/AppHeader.vue'
import SuccessAnimation from './components/SuccessAnimation.vue'
import ToastNotification from './components/ToastNotification.vue'
import MenuView from './views/MenuView.vue'
import FavoritesView from './views/FavoritesView.vue'
import CartView from './views/CartView.vue'
import { provideMenu } from './composables/useMenu'
const props = defineProps({ menu: Object, preview: Boolean })
if (props.preview) provideMenu(() => props.menu?.categories.flatMap(category => category.items) ?? [])
const view = ref('menu')
const cartRevision = ref(0)
const cartNotice = ref(false)
const textNotice = ref(null)
const textNoticeVisible = ref(false)
const feedbackMessages = {
 'cart-removed': 'Removed from cart',
 'favorite-saved': 'Saved to Favorites.',
 'favorite-removed': 'Removed from Favorites.',
}
const textSizes = [
 { id: 'normal', label: 'Normal', scale: 1 },
 { id: 'large', label: 'Large', scale: 1.2 },
 { id: 'extra-large', label: 'Extra Large', scale: 1.5 },
]
function savedTextSize() {
 try { return textSizes.find(size => size.id === localStorage.getItem('restaurant-text-size'))?.id ?? 'normal' }
 catch { return 'normal' }
}
const textSize = ref(props.preview ? 'normal' : savedTextSize())
watch(textSize, value => {
 document.documentElement.style.setProperty('--text-scale', textSizes.find(size => size.id === value).scale)
 document.documentElement.dataset.textSize = value
 if (!props.preview) {
  try { localStorage.setItem('restaurant-text-size', value) } catch { /* Keep controls usable when storage is unavailable. */ }
 }
}, { immediate: true })
let menuScroll = 0
let cartTimer
let textNoticeTimer
let textNoticeRevision = 0
async function navigate(next) {
 if (next === view.value) {
  if (next === 'menu') window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  return
 }
 if (view.value === 'menu') menuScroll = window.scrollY
 view.value = next
 await nextTick()
 window.scrollTo({ top: next === 'menu' ? menuScroll : 0, behavior: 'instant' })
 document.querySelector('h1')?.focus({ preventScroll: true })
}
function showFeedback(action) {
 if (action === 'cart-added') {
  cartRevision.value++
  cartNotice.value = true
  clearTimeout(cartTimer)
  cartTimer = setTimeout(() => { cartNotice.value = false }, 1500)
  return
 }
 const message = feedbackMessages[action]
 if (!message) return
 textNotice.value = {
  id: ++textNoticeRevision,
  message,
 }
 textNoticeVisible.value = true
 clearTimeout(textNoticeTimer)
 textNoticeTimer = setTimeout(() => { textNoticeVisible.value = false }, 1500)
}
onUnmounted(() => {
 clearTimeout(cartTimer)
 clearTimeout(textNoticeTimer)
 if (props.preview) {
  document.documentElement.style.removeProperty('--text-scale')
  delete document.documentElement.dataset.textSize
 }
})
</script>
<template>
 <div class="restaurant-app">
  <AppHeader
   :view="view"
   v-model:text-size="textSize"
   :text-sizes="textSizes"
   :cart-revision="cartRevision"
   :restaurant-name="menu?.restaurant.name"
   @navigate="navigate"
  />
  <main v-if="view === 'menu'" id="menu"><MenuView :menu="menu" @feedback="showFeedback" /></main>
  <FavoritesView v-else-if="view === 'favorites'" @navigate="navigate" @feedback="showFeedback" />
  <CartView v-else :sample-prices="!preview" @navigate="navigate" @feedback="showFeedback" />
  <div class="notification-stack">
   <ToastNotification :visible="cartNotice" success>
    <div :key="cartRevision"><SuccessAnimation /><p>Added to cart!</p></div>
   </ToastNotification>
   <ToastNotification :visible="textNoticeVisible">
    <p v-if="textNotice" :key="textNotice.id">{{ textNotice.message }}</p>
   </ToastNotification>
  </div>
 </div>
</template>
