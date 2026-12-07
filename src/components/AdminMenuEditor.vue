<script setup>
import { computed, ref, watch } from 'vue'
import { newMenuId, resolveMenuImage } from '../data/menu-draft'
import AdminImageField from './AdminImageField.vue'
import AdminRestaurantFields from './AdminRestaurantFields.vue'
import AdminReviewNotes from './AdminReviewNotes.vue'
import AppIcon from './AppIcon.vue'
import { money } from '../data/prototype-menu'

const props = defineProps({ draft: { type: Object, required: true } })
const selectedId = ref('')
const openedItem = ref('')
const categoryIndex = computed(() => props.draft.categories.findIndex(category => category.id === selectedId.value))
const category = computed(() => props.draft.categories[categoryIndex.value])

watch(() => props.draft.categories.map(entry => entry.id), ids => {
 if (!ids.includes(selectedId.value)) selectedId.value = ids[0] ?? ''
}, { immediate: true })

function displayPrice(item) {
 const fallback = props.draft.restaurant.currency === undefined ? 'USD' : props.draft.restaurant.currency
 return money(item.price, (item.currency || fallback || '').toUpperCase() || null)
}

function addCategory() {
 const id = newMenuId('category')
 props.draft.categories.push({ id, name: 'New category', description: '', items: [] })
 selectedId.value = id
}

function moveCategory(direction) {
 const entries = props.draft.categories
 const index = categoryIndex.value
 const target = index + direction
 if (index < 0 || target < 0 || target >= entries.length) return
 const [entry] = entries.splice(index, 1)
 entries.splice(target, 0, entry)
}

function deleteCategory() {
 const index = categoryIndex.value
 if (!category.value || !window.confirm(`Delete "${category.value.name || 'Untitled category'}" and its items from this draft?`)) return
 props.draft.categories.splice(index, 1)
 selectedId.value = props.draft.categories[Math.min(index, props.draft.categories.length - 1)]?.id ?? ''
}

function addItem() {
 const id = newMenuId('dish')
 category.value.items.push({ id, name: '', description: '', price: null, currency: null, image: '', dietaryInformation: [], ingredientTags: [], recommended: false })
 openedItem.value = id
}

function deleteItem(item) {
 if (!window.confirm(`Delete "${item.name || 'Untitled item'}" from this draft?`)) return
 const index = category.value.items.findIndex(entry => entry.id === item.id)
 if (index >= 0) category.value.items.splice(index, 1)
}
</script>

<template>
 <div class="admin-editor">
  <details class="admin-disclosure" open>
   <summary>Restaurant details</summary>
   <AdminRestaurantFields :draft="draft" />
   <AdminReviewNotes v-model="draft.reviewNotes" />
  </details>

  <div class="admin-row">
   <h3>Categories <span v-if="draft.categories.length" class="admin-muted">({{ draft.categories.length }})</span></h3>
   <button type="button" class="admin-secondary" @click="addCategory">Add category</button>
  </div>
  <nav v-if="draft.categories.length" class="admin-category-list" aria-label="Draft categories">
   <button v-for="entry in draft.categories" :key="entry.id" type="button" :aria-pressed="entry.id === selectedId" @click="selectedId = entry.id">
    {{ entry.name || 'Untitled category' }}
   </button>
  </nav>
  <p v-else class="admin-editor-empty">No categories or dishes yet. Upload a menu or add a category to get started.</p>

  <section v-if="category" :key="category.id" class="admin-category-editor" aria-label="Selected category">
   <div class="admin-row admin-category-actions">
    <h3>Category details</h3>
    <div class="admin-actions">
     <button type="button" class="admin-secondary" :disabled="categoryIndex === 0" @click="moveCategory(-1)">Move up</button>
     <button type="button" class="admin-secondary" :disabled="categoryIndex === draft.categories.length - 1" @click="moveCategory(1)">Move down</button>
     <button type="button" class="admin-text-button admin-danger" @click="deleteCategory">Delete category</button>
    </div>
   </div>
   <div class="admin-fields">
    <label>Category name<input v-model="category.name" type="text" /></label>
    <label>Category description<textarea v-model="category.description" rows="2" /></label>
   </div>
   <AdminReviewNotes v-model="category.reviewNotes" />
   <div class="admin-row admin-dish-heading">
    <h3>Dishes <span class="admin-muted">({{ category.items.length }})</span></h3>
    <button type="button" class="admin-secondary" @click="addItem">Add item</button>
   </div>
   <p v-if="!category.items.length" class="admin-muted">No items in this category yet.</p>
   <details v-for="item in category.items" :key="item.id" :open="openedItem === item.id" class="admin-disclosure admin-item">
    <summary class="admin-item-summary" @click.prevent="openedItem = openedItem === item.id ? '' : item.id">
     <img v-if="item.image" :src="resolveMenuImage(item.image)" alt="" loading="lazy" />
     <span v-else class="admin-item-placeholder" aria-hidden="true"><AppIcon name="image" /></span>
     <span class="admin-item-copy">
      <strong>{{ item.name || 'Untitled dish' }}</strong>
      <span v-if="item.reviewNotes?.length" class="admin-item-review">Needs review</span>
     </span>
     <span class="admin-item-price">{{ displayPrice(item) }}</span>
     <AppIcon name="chevron-down" />
    </summary>
    <div class="admin-fields">
     <div class="admin-dish-fields">
      <label>Dish name<input v-model="item.name" type="text" /></label>
      <label>Price<input v-model.number="item.price" type="number" min="0" step="any" inputmode="decimal" placeholder="Not set" /></label>
     </div>
     <label>Description<textarea v-model="item.description" rows="3" /></label>
     <div class="admin-dish-fields">
      <label>Item currency (optional)<input v-model.trim="item.currency" type="text" maxlength="3" autocapitalize="characters" placeholder="Use default currency" /></label>
      <label>Dietary information (one per line)
       <textarea :value="item.dietaryInformation?.join('\n') || ''" rows="2" @input="item.dietaryInformation = $event.target.value.split('\n')" />
      </label>
     </div>
     <div class="admin-dish-image"><AdminImageField v-model="item.image" label="Dish image" /></div>
     <AdminReviewNotes v-model="item.reviewNotes" />
     <div><button type="button" class="admin-text-button admin-danger" @click="deleteItem(item)">Delete item</button></div>
    </div>
   </details>
  </section>
 </div>
</template>
