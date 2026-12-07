<script setup>
import { computed } from 'vue'
import { reviewSuggestion } from '../data/reviewSuggestions'

const notes = defineModel({ type: Array })
const suggestions = computed(() => [...new Set((notes.value ?? []).filter(note => note.trim()).map(reviewSuggestion))])
</script>

<template>
 <div v-if="suggestions.length" class="admin-local-note admin-review-notes">
  <strong>Review suggestions</strong>
  <ul><li v-for="suggestion in suggestions" :key="suggestion">{{ suggestion }}</li></ul>
  <div class="admin-row">
   <details class="admin-review-source">
    <summary>Original notes</summary>
    <ul><li v-for="(note, index) in notes" :key="index">{{ note }}</li></ul>
   </details>
   <button type="button" class="admin-text-button" @click="notes = []">Mark reviewed</button>
  </div>
 </div>
</template>
