import { computed, hasInjectionContext, inject, provide, ref, watch } from 'vue'
import { menuItems } from '../data/prototype-menu'

const menuKey = Symbol('menu')
function read(key, fallback) {
 try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback }
}

function createMenu(items, persistent = false) {
 const catalog = computed(() => new Map(items().map(item => [item.id, item])))
 const saved = persistent ? read('dtf-favorites', []) : []
 const storedCart = persistent ? read('dtf-cart', {}) : {}
 const favorites = ref(Array.isArray(saved) ? saved.filter(id => catalog.value.has(id)) : [])
 const cart = ref(Object.fromEntries(Object.entries(storedCart && typeof storedCart === 'object' ? storedCart : {})
  .filter(([id, quantity]) => catalog.value.has(id) && Number.isInteger(quantity) && quantity > 0)))
 const favoriteItems = computed(() => items().filter(item => favorites.value.includes(item.id)))
 const cartCurrency = computed(() => Object.keys(cart.value).map(id => catalog.value.get(id)).find(validPrice)?.currency ?? null)
 const cartItems = computed(() => items().filter(item => getQuantity(item.id) && canAdd(item.id))
  .map(item => ({ ...item, quantity: getQuantity(item.id) })))
 const count = computed(() => cartItems.value.reduce((sum, item) => sum + item.quantity, 0))
 const total = computed(() => cartItems.value.reduce((sum, item) => sum + item.price * item.quantity, 0))

 if (persistent) {
  for (const [key, value] of [['dtf-favorites', favorites], ['dtf-cart', cart]]) {
   watch(value, data => { try { localStorage.setItem(key, JSON.stringify(data)) } catch { /* browsing still works when storage is unavailable */ } }, { deep: true })
  }
 } else {
  watch(catalog, entries => {
   favorites.value = favorites.value.filter(id => entries.has(id))
   for (const id of Object.keys(cart.value)) if (!canAdd(id)) delete cart.value[id]
  })
 }

 function getQuantity(id) {
  const quantity = cart.value[id]
  return Number.isInteger(quantity) ? quantity : 0
 }
 function toggleFavorite(id) { favorites.value = favorites.value.includes(id) ? favorites.value.filter(value => value !== id) : [...favorites.value, id] }
 function validPrice(item) { return Number.isFinite(item?.price) && /^[A-Z]{3}$/.test(item.currency ?? '') }
 function canAdd(id) {
  const item = catalog.value.get(id)
  return validPrice(item) && (!cartCurrency.value || cartCurrency.value === item.currency)
 }
 function changeQuantity(id, delta) {
  if (delta > 0 && !canAdd(id)) return
  const quantity = getQuantity(id) + delta
  if (quantity <= 0) delete cart.value[id]
  else cart.value[id] = quantity
 }
 function remove(id) { delete cart.value[id] }
 return { favorites, favoriteItems, cartItems, count, total, cartCurrency, canAdd, getQuantity, toggleFavorite, changeQuantity, remove }
}

const customerMenu = createMenu(() => menuItems, true)

export function provideMenu(items) {
 provide(menuKey, createMenu(items))
}

export function useMenu() {
 return hasInjectionContext() ? inject(menuKey, customerMenu) : customerMenu
}
