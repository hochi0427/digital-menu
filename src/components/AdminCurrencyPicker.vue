<script setup>
import { computed, nextTick, ref, useId } from 'vue'
import { currencyOptions, defaultMenuCurrency } from '../data/menuCurrency'
import AppIcon from './AppIcon.vue'

const currency = defineModel({ type: String, default: defaultMenuCurrency })
const listId = useId()
const open = ref(false)
const query = ref('')
const highlighted = ref(-1)
const selectedCode = computed(() => currency.value || defaultMenuCurrency)
const selected = computed(() => currencyOptions.find(option => option.code === selectedCode.value))
const label = computed(() => selected.value ? `${selected.value.code} — ${selected.value.name}` : selectedCode.value)
const normalize = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('en')
const filtered = computed(() => {
 const words = normalize(query.value).trim().split(/\s+/)
 return currencyOptions.filter(option => words.every(word => normalize(`${option.code} ${option.name}`).includes(word)))
})

function enter() {
 if (open.value) return
 query.value = ''
 highlighted.value = -1
 open.value = true
}

function close() {
 open.value = false
 highlighted.value = -1
}

function search(event) {
 open.value = true
 query.value = event.target.value
 highlighted.value = -1
}

function choose(option) {
 currency.value = option.code
 close()
}

function chooseFromKeyboard() {
 const option = filtered.value[highlighted.value] ?? (filtered.value.length === 1 ? filtered.value[0] : null)
 if (open.value && option) choose(option)
}

async function move(direction) {
 enter()
 const count = filtered.value.length
 if (!count) return
 highlighted.value = highlighted.value < 0 ? (direction > 0 ? 0 : count - 1)
  : (highlighted.value + direction + count) % count
 await nextTick()
 document.getElementById(`${listId}-option-${highlighted.value}`)?.scrollIntoView({ block: 'nearest' })
}
</script>

<template>
 <div class="admin-currency-picker">
  <label :for="`${listId}-input`">Default currency</label>
  <div class="admin-currency-input">
   <input
    :id="`${listId}-input`" role="combobox" type="text" autocomplete="off"
    aria-autocomplete="list" :aria-expanded="open" :aria-controls="listId"
    :aria-activedescendant="open && highlighted >= 0 ? `${listId}-option-${highlighted}` : undefined"
    :value="open ? query : label" placeholder="Search by code or currency name"
    @focus="enter" @click="enter" @blur="close" @input="search"
    @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)"
    @keydown.enter.prevent="chooseFromKeyboard" @keydown.escape.prevent="close"
   />
   <AppIcon name="chevron-down" />
  </div>
  <ul v-show="open" :id="listId" class="admin-currency-options" role="listbox" aria-label="Currencies">
   <li
    v-for="(option, index) in filtered" :id="`${listId}-option-${index}`" :key="option.code"
    role="option" :aria-selected="option.code === selectedCode" :class="{ 'is-highlighted': highlighted === index }"
    @mousedown.prevent @click="choose(option)"
   ><strong>{{ option.code }}</strong>{{ option.name }}</li>
   <li v-if="!filtered.length" class="admin-muted" role="presentation">No currencies match your search.</li>
  </ul>
 </div>
</template>
