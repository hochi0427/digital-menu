<script setup>
import { ref } from 'vue'
import AdminFilePicker from './AdminFilePicker.vue'
import { resolveMenuImage } from '../data/menu-draft'
import { readMenuImage } from '../services/menuFiles'

defineProps({ label: String })
const image = defineModel({ type: String, default: '' })
const error = ref('')
const filename = ref('')
let revision = 0

async function replace(file) {
 const request = ++revision
 error.value = ''
 try {
  const value = await readMenuImage(file)
  if (request === revision) {
   image.value = value
   filename.value = file.name
  }
 } catch (problem) {
  if (request === revision) error.value = problem.message
 }
}

function clear() {
 revision++
 image.value = ''
 filename.value = ''
 error.value = ''
}
</script>

<template>
 <div class="admin-image-field">
  <img v-if="image" :src="resolveMenuImage(image)" :alt="label" loading="lazy" />
  <div>
   <p class="admin-field-label">{{ label }}</p>
   <AdminFilePicker :label="label" :filename="filename" :has-file="!!image" accept="image/jpeg,image/png,image/webp,image/gif" @select="replace" />
   <button v-if="image" type="button" class="admin-text-button" @click="clear">Remove image</button>
   <p v-if="error" class="admin-error" role="alert">{{ error }}</p>
  </div>
 </div>
</template>
