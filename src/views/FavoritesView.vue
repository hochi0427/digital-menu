<script setup>
import { useMenu } from '../composables/useMenu'
import MenuItem from '../components/MenuItem.vue'
import AppIcon from '../components/AppIcon.vue'
defineEmits(['navigate', 'feedback'])
const { favoriteItems } = useMenu()
</script>
<template><main class="collection-view"><button class="back-link" @click="$emit('navigate', 'menu')"><AppIcon name="back" /> Back to menu</button><h1 tabindex="-1">Your favorites</h1><p class="view-description">A little inspiration for your next bite.</p><p v-if="favoriteItems.length" class="collection-count">{{ favoriteItems.length }} saved {{ favoriteItems.length === 1 ? 'dish' : 'dishes' }}</p><MenuItem v-for="item in favoriteItems" :key="item.id" :item="item" @feedback="$emit('feedback', $event)" /><div v-if="!favoriteItems.length" class="empty-state"><AppIcon name="heart" /><h2>Find your favorites</h2><p>Tap a heart as you browse to keep the dishes you’d love to try.</p><button class="primary-button" @click="$emit('navigate', 'menu')">Explore the menu</button></div></main></template>
