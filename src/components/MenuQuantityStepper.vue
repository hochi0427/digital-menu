<script setup>
import { ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import RollingQuantity from './RollingQuantity.vue'

const props = defineProps({ name: String, quantity: Number, disabled: Boolean })
defineEmits(['increase', 'decrease'])
const minus = ref(null)
const plus = ref(null)

watch(() => props.quantity, quantity => {
 if (!quantity && document.activeElement === minus.value) plus.value?.focus({ preventScroll: true })
})
</script>

<template>
 <div class="menu-stepper" :class="{ expanded: quantity > 0 }" role="group" :aria-label="`${name} cart quantity`">
  <div class="stepper-extra" :inert="quantity === 0">
   <button ref="minus" type="button" :aria-label="`Decrease ${name} quantity`" @click="$emit('decrease')"><AppIcon name="minus" /></button>
   <RollingQuantity :value="quantity" />
  </div>
  <button ref="plus" type="button" :disabled="disabled" :aria-label="quantity ? `Increase ${name} quantity` : `Add ${name} to cart`" @click="$emit('increase')"><AppIcon name="plus" /></button>
 </div>
</template>

<style scoped>
.menu-stepper {
 --stepper-size: calc(var(--dish-action-size, 32px) * var(--text-scale, 1));
 --control-width: calc(var(--stepper-size) - 2px);
 --number-width: calc(36px * var(--text-scale, 1));
 display: flex;
 justify-content: flex-end;
 align-items: center;
 inline-size: var(--stepper-size);
 block-size: var(--stepper-size);
 overflow: hidden;
 border: 1px solid var(--line);
 border-radius: 999px;
 color: var(--green);
 background: #fff;
 transition: inline-size 230ms ease;
}
.menu-stepper.expanded {
 inline-size: calc(var(--stepper-size) + var(--control-width) + var(--number-width));
}
.stepper-extra {
 display: flex;
 flex-shrink: 0;
 align-items: center;
 block-size: 100%;
 opacity: 0;
 transition: opacity 180ms ease;
}
.expanded .stepper-extra { opacity: 1; }
.menu-stepper button {
 display: grid;
 flex: 0 0 var(--control-width);
 place-items: center;
 inline-size: var(--control-width);
 block-size: 100%;
 padding: 0;
 border-radius: 999px;
}
.menu-stepper button:focus-visible { outline-offset: -3px; }
.menu-stepper button:disabled { opacity: .45; cursor: default; }
.menu-stepper svg {
 width: calc(20px * var(--text-scale, 1));
 height: calc(20px * var(--text-scale, 1));
}
.stepper-extra .quantity-value { inline-size: var(--number-width); }
</style>
