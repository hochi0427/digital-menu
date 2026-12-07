<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import { useMenu } from '../composables/useMenu'
defineProps({ view: String, textSizes: Array, cartRevision: Number, restaurantName: String })
defineEmits(['navigate'])
const textSize = defineModel('textSize', { type: String, required: true })
const { count } = useMenu()
const picker = ref(null)
const trigger = ref(null)
const pickerOpen = ref(false)

function togglePicker() {
 pickerOpen.value = !pickerOpen.value
 if (pickerOpen.value) trigger.value?.focus()
}

function closePicker() {
 if (!pickerOpen.value) return
 pickerOpen.value = false
 trigger.value?.focus()
}

function chooseSize(size) {
 textSize.value = size
 closePicker()
}

function dismissOutside(event) {
 if (pickerOpen.value && !picker.value?.contains(event.target)) pickerOpen.value = false
}

onMounted(() => {
 document.addEventListener('pointerdown', dismissOutside)
 document.addEventListener('focusin', dismissOutside)
})
onUnmounted(() => {
 document.removeEventListener('pointerdown', dismissOutside)
 document.removeEventListener('focusin', dismissOutside)
})
</script>
<template>
 <header class="app-header">
  <component :is="view === 'menu' ? 'h1' : 'div'" class="brand-heading" :tabindex="view === 'menu' ? -1 : undefined">
   <button type="button" class="brand" :title="restaurantName || undefined" @click="$emit('navigate', 'menu')">{{ restaurantName || 'Our menu' }}</button>
  </component>
  <div class="header-actions">
   <button class="icon-button header-icon" :class="{ selected: view === 'favorites' }" aria-label="View favorites" @click="$emit('navigate', 'favorites')"><AppIcon name="heart" /></button>
   <button class="icon-button header-icon" :class="{ selected: view === 'cart' }" aria-label="View cart" @click="$emit('navigate', 'cart')">
    <AppIcon :key="cartRevision" name="cart" :class="{ 'feedback-bounce': cartRevision }" />
    <span v-if="count" :key="`count-${cartRevision}`" class="cart-badge" :class="{ 'feedback-bounce': cartRevision }">{{ count }}</span>
   </button>
   <div ref="picker" class="text-size-picker" @keydown.esc="closePicker">
    <button ref="trigger" type="button" class="icon-button header-icon text-size-trigger" :class="{ selected: pickerOpen || textSize !== 'normal' }" aria-label="Text size" :aria-expanded="pickerOpen" aria-controls="text-size-options" @click="togglePicker">
     <span class="text-size-symbol" aria-hidden="true"><span>A</span>A</span>
     <AppIcon name="chevron-down" />
    </button>
    <div v-show="pickerOpen" id="text-size-options" class="text-size-options" role="group" aria-labelledby="text-size-heading">
     <p id="text-size-heading">Text size</p>
     <button v-for="size in textSizes" :key="size.id" type="button" :aria-pressed="textSize === size.id" :style="{ fontSize: `${size.scale * 1.25}rem` }" @click="chooseSize(size.id)">
      <span>{{ size.label }}</span>
      <span v-if="textSize === size.id" aria-hidden="true">✓</span>
     </button>
    </div>
   </div>
  </div>
 </header>
</template>
