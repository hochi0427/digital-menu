import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { nextTick } from 'vue'

// Exercise the real composable through Vite, including asset/JSON imports.
const storage = new Map()
globalThis.localStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
}
const server = await createServer({ configFile: false, server: { middlewareMode: true, ws: false }, appType: 'custom' })
try {
  const { categories, menuItems, money } = await server.ssrLoadModule('/src/data/prototype-menu.js')
  const { useMenu } = await server.ssrLoadModule('/src/composables/useMenu.js')
  assert.equal(categories.length, 6)
  assert.ok(categories.every(category => category.items.length === 6))
  assert.equal(new Set(menuItems.map(item => item.id)).size, 36)
  assert.ok(menuItems.every(item => item.image && item.description && item.price > 0))
  const state = useMenu()
  const menuState = useMenu()
  const item = menuItems[0]
  assert.equal(menuState.getQuantity(item.id), 0)
  assert.equal(state.count.value, 0)
  state.toggleFavorite(item.id)
  assert.equal(state.favoriteItems.value[0].id, item.id)
  state.changeQuantity(item.id, 1)
  state.changeQuantity(item.id, 1)
  assert.equal(menuState.getQuantity(item.id), 2)
  assert.equal(state.count.value, 2)
  assert.equal(state.total.value, item.price * 2)
  state.changeQuantity(item.id, -1)
  assert.equal(menuState.getQuantity(item.id), 1)
  assert.equal(state.count.value, 1)
  assert.equal(state.total.value, item.price)
  await nextTick()
  assert.deepEqual(JSON.parse(storage.get('dtf-favorites')), [item.id])
  assert.deepEqual(JSON.parse(storage.get('dtf-cart')), { [item.id]: 1 })
  state.changeQuantity(item.id, -1)
  assert.equal(state.cartItems.value.length, 0)
  state.changeQuantity(item.id, 1)
  state.remove(item.id)
  assert.equal(menuState.getQuantity(item.id), 0)
  assert.equal(state.total.value, 0)
  state.toggleFavorite(item.id)
  assert.equal(state.favoriteItems.value.length, 0)
  console.log('Passed: 36 dishes, six categories, image mappings, favorites, cart quantities/removal/totals, and localStorage writes.')

  const { blankDraft, hasPreviewMenu, sampleDraft, validateMenuDraft, previewMenu, withDefaultMenuCurrency } = await server.ssrLoadModule('/src/data/menu-draft.js')
  const { default: originalMenu } = await server.ssrLoadModule('/src/data/menu-assets.json')
  const sample = sampleDraft()
  const blank = blankDraft()
  assert.deepEqual(blank.categories, [])
  assert.equal(blank.restaurant.currency, 'USD')
  assert.equal(hasPreviewMenu(blank), false)
  assert.equal(hasPreviewMenu({ ...blank, categories: sample.categories }), false)
  assert.equal(hasPreviewMenu(validateMenuDraft(sample).draft), true)
  const extracted = validateMenuDraft({ restaurant: { currency: null }, categories: [{
   name: '', items: [{ name: '天ぷら', price: 900, currency: 'JPY', image: '', dietaryInformation: ['ベジタリアン'], reviewNotes: ['Check label.'] }],
  }] }, { allowIncomplete: true })
  assert.deepEqual(extracted.errors, [])
  assert.equal(extracted.draft.restaurant.currency, null)
  const defaulted = withDefaultMenuCurrency(extracted.draft)
  assert.equal(defaulted.restaurant.currency, 'USD')
  assert.equal(withDefaultMenuCurrency(defaulted), defaulted)
  assert.equal(previewMenu(defaulted).categories[0].items[0].currency, 'JPY')
  assert.equal(extracted.draft.categories[0].items[0].image, '')
  assert.deepEqual(extracted.draft.categories[0].items[0].dietaryInformation, ['ベジタリアン'])
  assert.deepEqual(extracted.draft.categories[0].items[0].reviewNotes, ['Check label.'])
  assert.equal(money(900.25, 'JPY'), '¥900')
  assert.equal(money(900.25, 'EUR'), '€900.25')
  assert.equal(money(8.1, 'KWD'), 'KWD\u00a08.100')
  assert.doesNotMatch(money(900, null), /\$/)
  const { applyMenuCurrency, currencyOptions } = await server.ssrLoadModule('/src/data/menuCurrency.js')
  assert.equal(currencyOptions.find(option => option.code === 'JPY').name, 'Japanese Yen')
  const itemWithCurrency = extracted.draft.categories[0].items[0]
  applyMenuCurrency(extracted.draft, 'EUR')
  assert.equal(withDefaultMenuCurrency(extracted.draft).restaurant.currency, 'EUR')
  assert.equal(itemWithCurrency.price, 900)
  assert.equal(itemWithCurrency.currency, null)
  assert.equal(previewMenu(extracted.draft).categories[0].items[0].currency, 'EUR')
  assert.deepEqual(validateMenuDraft(sample, { readyToExport: true }).errors, [])
  assert.equal(previewMenu(sample).categories[0].items[0].image, menuItems[0].image)
  const original = validateMenuDraft(originalMenu)
  assert.deepEqual(original.errors, [])
  assert.equal(original.draft.categories.flatMap(category => category.items).length, originalMenu.items.length)
  assert.equal(original.draft.categories[0].items[0].price, null)
  assert.ok(validateMenuDraft(original.draft, { readyToExport: true }).errors.some(error => /numeric price/.test(error)))

  const invalidDish = { id: 'same', name: 'Dish', price: -1, image: 'javascript:alert(1)' }
  const invalid = validateMenuDraft({ categories: [{ id: 'category', name: 'Lunch', items: [invalidDish, invalidDish] }] })
  assert.ok(invalid.errors.some(error => /reuses the ID/.test(error)))
  assert.ok(invalid.errors.some(error => /numeric price/.test(error)))
  assert.ok(invalid.errors.some(error => /invalid image/.test(error)))
  assert.ok(validateMenuDraft({ categories: [], items: [{ category: 'missing' }] }).errors.some(error => /unknown category/.test(error)))
  console.log('Passed: draft schema, legacy JSON import, image mapping, export validation, and invalid input handling.')
} finally {
  await server.close()
  delete globalThis.localStorage
}
