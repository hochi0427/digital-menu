<script setup>
import { computed, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import DishDetails from './DishDetails.vue'
import MenuQuantityStepper from './MenuQuantityStepper.vue'
import { useMenu } from '../composables/useMenu'
import { money } from '../data/prototype-menu'
const props = defineProps({ item: Object })
const emit = defineEmits(['feedback'])
const showDetails = ref(false)
const heartRevision = ref(0)
const { favorites, toggleFavorite, changeQuantity, getQuantity, canAdd } = useMenu()
const isFavorite = computed(() => favorites.value.includes(props.item.id))
const quantity = computed(() => getQuantity(props.item.id))
const addable = computed(() => canAdd(props.item.id))
function add() {
 if (!addable.value) return
 changeQuantity(props.item.id, 1)
 emit('feedback', 'cart-added')
}
function subtract() {
 if (!quantity.value) return
 changeQuantity(props.item.id, -1)
 if (!quantity.value) emit('feedback', 'cart-removed')
}
function favorite() {
 toggleFavorite(props.item.id)
 heartRevision.value++
 emit('feedback', isFavorite.value ? 'favorite-saved' : 'favorite-removed')
}
</script>
<template>
 <article class="menu-item" @click="showDetails = true">
  <img v-if="item.image" class="dish-image" :src="item.image" :alt="item.name" loading="lazy" width="96" height="96" />
  <div v-else class="dish-image" aria-hidden="true"></div>
  <span v-if="item.recommended" class="recommendation-star" role="img" aria-label="Recommended" title="Recommended"><AppIcon name="star" /></span>
  <div class="dish-copy"><h3><button class="dish-title" aria-haspopup="dialog" @click.stop="showDetails = true">{{ item.name }}</button></h3><p class="price">{{ money(item.price, item.currency) }}</p><p class="dish-description">{{ item.description }}</p></div>
  <div class="dish-actions" @click.stop>
   <button class="icon-button favorite-button" :class="{ selected: isFavorite }" :aria-label="`${isFavorite ? 'Remove' : 'Save'} ${item.name} ${isFavorite ? 'from' : 'to'} favorites`" :aria-pressed="isFavorite" @click="favorite">
    <AppIcon :key="heartRevision" name="heart" :class="{ 'heart-pop': heartRevision && isFavorite, 'heart-shrink': heartRevision && !isFavorite }" />
    <span v-if="heartRevision && isFavorite" :key="`burst-${heartRevision}`" class="heart-particles" aria-hidden="true">
     <span v-for="particle in 6" :key="particle" :style="{ '--burst-angle': `${particle * 60 + 12}deg` }"></span>
    </span>
   </button>
  </div>
  <MenuQuantityStepper class="dish-stepper" :name="item.name" :quantity="quantity" :disabled="!addable" @click.stop @increase="add" @decrease="subtract" />
 </article>
 <DishDetails v-if="showDetails" :item="item" :addable="addable" @add="add" @close="showDetails = false" />
</template>
