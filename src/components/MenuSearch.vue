<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import AppIcon from './AppIcon.vue'
import { ingredientFilters } from '../data/menu-filters'
const props = defineProps({ modelValue: String, filters: { type: Array, default: () => [] } })
const emit = defineEmits(['update:modelValue', 'update:filters'])
const expanded = ref(false)
const root = ref(null)
const filterButton = ref(null)
function toggleFilter(id) {
 emit('update:filters', props.filters.includes(id) ? props.filters.filter(value => value !== id) : [...props.filters, id])
}
function closeOutside(event) {
 if (!root.value?.contains(event.target)) expanded.value = false
}
function closeFilters() {
 if (!expanded.value) return
 expanded.value = false
 filterButton.value?.focus()
}
onMounted(() => document.addEventListener('pointerdown', closeOutside))
onUnmounted(() => document.removeEventListener('pointerdown', closeOutside))
</script>

<template>
 <div ref="root" class="menu-search" role="search" aria-label="Search menu" @keydown.esc="closeFilters">
  <div class="search-controls">
   <label class="search-field" for="menu-search-input">
    <AppIcon name="search" />
    <input id="menu-search-input" type="search" :value="modelValue" placeholder="Search dishes…" aria-label="Search dishes by name or description" autocomplete="off" @input="$emit('update:modelValue', $event.target.value)" @keydown.esc="$emit('update:modelValue', '')" />
    <button v-if="modelValue" type="button" aria-label="Clear search" @click="$emit('update:modelValue', '')"><AppIcon name="close" /></button>
   </label>
   <button ref="filterButton" type="button" class="filter-toggle" :class="{ 'has-filters': filters.length }" :aria-expanded="expanded" aria-controls="ingredient-filters" @click="expanded = !expanded">
    <AppIcon name="filter" /><span>Filter<span v-if="filters.length"> ({{ filters.length }})</span></span>
   </button>
  </div>
  <div v-if="expanded" id="ingredient-filters" class="filter-panel">
   <div class="filter-heading"><span>Filter dishes</span><button type="button" @click="$emit('update:filters', [])">Clear filters</button></div>
   <div class="filter-options" role="group" aria-label="Dish filters">
    <button type="button" :aria-pressed="!filters.length" @click="$emit('update:filters', [])">All</button>
    <button v-for="filter in ingredientFilters" :key="filter.id" type="button" :aria-pressed="filters.includes(filter.id)" @click="toggleFilter(filter.id)">{{ filter.label }}</button>
   </div>
   <p>Choose one or more. Dishes can match any selected option.</p>
  </div>
  <div v-if="filters.length && !expanded" class="selected-filters" aria-label="Selected dish filters">
   <button v-for="filter in ingredientFilters.filter(option => filters.includes(option.id))" :key="filter.id" type="button" :aria-label="`Remove ${filter.label} filter`" @click="toggleFilter(filter.id)">{{ filter.label }}<AppIcon name="close" /></button>
  </div>
 </div>
</template>
