<script setup>
import { ref, watch } from 'vue'

const props = defineProps({ value: Number })
const direction = ref('quantity-up')
watch(() => props.value, (value, previous) => {
 direction.value = value > previous ? 'quantity-up' : 'quantity-down'
})
</script>

<template>
 <span class="quantity-value" :aria-label="`Quantity: ${value}`">
  <Transition :name="direction">
   <span :key="value" class="quantity-digit" aria-hidden="true">{{ value }}</span>
  </Transition>
 </span>
</template>

<style scoped>
.quantity-value {
 display: grid;
 min-inline-size: max(25px, 3ch);
 block-size: 1.4em;
 overflow: hidden;
 text-align: center;
 line-height: 1.4;
 font-size: calc(13px * var(--text-scale, 1));
 font-variant-numeric: tabular-nums;
}
.quantity-digit { grid-area: 1 / 1; }
.quantity-up-enter-active,
.quantity-up-leave-active,
.quantity-down-enter-active,
.quantity-down-leave-active { transition: transform 220ms ease-out, opacity 220ms ease-out; }
.quantity-up-enter-from,
.quantity-down-leave-to { transform: translateY(100%); opacity: 0; }
.quantity-down-enter-from,
.quantity-up-leave-to { transform: translateY(-100%); opacity: 0; }
@media (prefers-reduced-motion: reduce) {
 .quantity-up-enter-from,
 .quantity-up-leave-to,
 .quantity-down-enter-from,
 .quantity-down-leave-to { transform: none; opacity: 1; }
}
</style>
