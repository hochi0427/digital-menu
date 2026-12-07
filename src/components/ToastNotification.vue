<script setup>
defineProps({ visible: Boolean, success: Boolean })
</script>

<template>
 <div role="status" aria-atomic="true">
  <Transition name="toast">
   <div v-if="visible" class="toast" :class="{ 'toast-success': success }"><slot /></div>
  </Transition>
 </div>
</template>
