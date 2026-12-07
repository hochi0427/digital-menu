<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import AppIcon from './AppIcon.vue'
import { money } from '../data/prototype-menu'

defineProps({ item: Object, addable: Boolean })
const emit = defineEmits(['close', 'add'])
const dialog = ref(null)
let previousOverflow

function addToCart() {
 emit('add')
 dialog.value.close()
}

function closeOnBackdrop(event) {
 if (event.target !== dialog.value) return
 const rect = dialog.value.getBoundingClientRect()
 if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.value.close()
}
onMounted(() => {
 previousOverflow = document.body.style.overflow
 document.body.style.overflow = 'hidden'
 dialog.value.showModal()
})
onUnmounted(() => { document.body.style.overflow = previousOverflow })
</script>

<template>
 <Teleport to="body">
  <dialog ref="dialog" class="dish-dialog" :aria-labelledby="`dish-detail-${item.id}`" :aria-describedby="`dish-description-${item.id}`" @close="$emit('close')" @click="closeOnBackdrop">
   <button class="icon-button dish-dialog-close" aria-label="Close dish details" autofocus @click="dialog.close()"><AppIcon name="close" /></button>
   <img v-if="item.image" class="dish-dialog-image" :src="item.image" :alt="item.name" width="370" height="210" />
   <div v-else class="dish-dialog-image" aria-hidden="true"></div>
   <div class="dish-dialog-content">
    <h2 :id="`dish-detail-${item.id}`">{{ item.name }}</h2>
    <p class="price">{{ money(item.price, item.currency) }}</p>
    <p :id="`dish-description-${item.id}`" class="dish-full-description">{{ item.description }}</p>
    <p v-if="item.dietaryInformation?.length" class="dish-full-description">Dietary information: {{ item.dietaryInformation.join(', ') }}</p>
    <p v-if="!addable" class="dish-full-description">{{ !Number.isFinite(item.price) ? 'This item does not have a price yet.' : !item.currency ? 'This item does not have a confirmed currency.' : 'Only one currency can be added to the cart at a time.' }}</p>
    <button type="button" class="primary-button full-width dish-dialog-add" :disabled="!addable" :aria-label="`Add ${item.name} to cart`" @click="addToCart"><AppIcon name="plus" /><span>Add to cart</span></button>
   </div>
  </dialog>
 </Teleport>
</template>
