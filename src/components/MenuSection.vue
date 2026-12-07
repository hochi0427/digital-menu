<script setup>
import MenuItem from './MenuItem.vue'
defineProps({ category: Object, index: Number })
defineEmits(['feedback'])
</script>
<template><section :id="category.id" class="menu-section" :class="{ sage: index % 2 === 0 }" :aria-labelledby="`${category.id}-title`"><div class="section-heading"><h2 :id="`${category.id}-title`">{{ category.name }}</h2><span>{{ category.items.length }} dishes</span></div><p class="section-description">{{ category.description }}</p><MenuItem v-for="item in category.items" :key="item.id" :item="item" @feedback="$emit('feedback', $event)" /></section></template>
