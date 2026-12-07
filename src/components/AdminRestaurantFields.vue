<script setup>
import { computed } from 'vue'
import AdminImageField from './AdminImageField.vue'
import AdminCurrencyPicker from './AdminCurrencyPicker.vue'
import { applyMenuCurrency } from '../data/menuCurrency'

const props = defineProps({ draft: { type: Object, required: true } })
const restaurant = computed(() => props.draft.restaurant)
</script>

<template>
 <div class="admin-fields">
  <label>Restaurant name<input v-model="restaurant.name" type="text" autocomplete="organization" placeholder="Your restaurant" /></label>
  <div class="admin-currency-field">
   <AdminCurrencyPicker :model-value="restaurant.currency === undefined ? 'USD' : restaurant.currency" @update:model-value="applyMenuCurrency(draft, $event)" />
   <p class="admin-muted">Changing the default applies it to all dishes without converting amounts. You can still set an item currency afterward.</p>
  </div>
  <AdminImageField v-model="restaurant.coverImage" label="Restaurant cover image" />
 </div>
</template>
