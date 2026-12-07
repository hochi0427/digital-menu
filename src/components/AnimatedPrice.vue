<script setup>
import { ref, watch } from 'vue'
import { money } from '../data/prototype-menu'

const props = defineProps({ amount: Number, currency: String })
const revision = ref(0)
watch([() => props.amount, () => props.currency], () => { revision.value++ })
</script>

<template>
 <span :key="revision" class="animated-price" :class="{ 'price-updated': revision }">{{ money(amount, currency) }}</span>
</template>

<style scoped>
.animated-price { display: inline-block; white-space: nowrap; }
@media (prefers-reduced-motion: no-preference) {
 .price-updated { animation: price-pulse 220ms ease-out; }
}
@keyframes price-pulse {
 0%, 100% { transform: scale(1); }
 45% { transform: scale(1.06); }
}
</style>
