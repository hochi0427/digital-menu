<script setup>
import { computed, ref } from 'vue'

const props = defineProps({ accept: String, filename: String, label: String, hasFile: Boolean, multiple: Boolean, disabled: Boolean })
const emit = defineEmits(['select'])
const input = ref(null)
const action = computed(() => props.filename || props.hasFile ? (props.multiple ? 'Add More Files' : 'Change File') : (props.multiple ? 'Choose Files' : 'Choose File'))

function select(event) {
 const files = Array.from(event.target.files)
 event.target.value = ''
 if (files.length) emit('select', props.multiple ? files : files[0])
}
</script>

<template>
 <div class="admin-file-picker">
  <input ref="input" type="file" :accept="accept" :aria-label="label" :multiple="multiple" :disabled="disabled" hidden @change="select" />
  <button type="button" class="admin-secondary" :aria-label="label ? `${action}: ${label}` : action" :disabled="disabled" @click="input?.click()">{{ action }}</button>
  <span class="admin-muted" aria-live="polite">{{ filename || 'No file selected' }}</span>
 </div>
</template>
