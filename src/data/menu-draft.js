import cover from '../assets/images/menu-hero.jpg'
import { categories as sampleCategories, dishThumbnail } from './prototype-menu'
import { getIngredientTags } from './menu-filters'
import { defaultMenuCurrency } from './menuCurrency'

export const newMenuId = kind => `${kind}-${Array.from(crypto.getRandomValues(new Uint32Array(3)), value => value.toString(36)).join('-')}`
export const copyDraft = draft => JSON.parse(JSON.stringify(draft))
export const blankDraft = () => ({ schemaVersion: 1, restaurant: { name: '', coverImage: '', currency: defaultMenuCurrency }, categories: [], awaitingImport: true })

export function withDefaultMenuCurrency(draft) {
 if (draft.restaurant.currency?.trim()) return draft
 return { ...draft, restaurant: { ...draft.restaurant, currency: defaultMenuCurrency } }
}
export const hasPreviewMenu = draft => Boolean(draft && !draft.awaitingImport && draft.categories.some(category => category.items.length))
const coverAsset = 'asset:restaurant-cover'
const dishAsset = id => `asset:menu/${id}`
const idPattern = /^[a-z0-9][a-z0-9_-]*$/i
const dataImage = /^data:image\/(?:jpeg|png|webp|gif);base64,[a-z0-9+/]+=*$/i

export function resolveMenuImage(value = '') {
 if (value === coverAsset) return cover
 if (value.startsWith('asset:menu/')) return dishThumbnail(value.slice(11)) ?? ''
 return value
}

export function sampleDraft() {
 return {
  schemaVersion: 1,
  restaurant: { name: 'Din Tai Fung', coverImage: coverAsset },
  categories: sampleCategories.map(({ id, name, description, items }) => ({
   id, name, description,
   items: items.map(({ id: dishId, name: dishName, nameZh, description: dishDescription, descriptionZh, price, recommended, ingredientTags }) => ({
    id: dishId, name: dishName, nameZh, description: dishDescription, descriptionZh, price, recommended, ingredientTags, image: dishAsset(dishId),
   })),
  })),
 }
}

function imagePath(value, context, errors) {
 if (value == null || value === '') return ''
 if (typeof value === 'string' && (
  dataImage.test(value) || /^https:\/\/[^\s]+$/i.test(value) ||
  (value.startsWith('asset:') && resolveMenuImage(value)) ||
  /^\/(?!\/)[a-z0-9_/-]+\.(?:jpe?g|png|webp|gif)$/i.test(value)
 )) return value
 errors.push(`${context} has an invalid image. Use an HTTPS URL or an embedded JPG, PNG, WebP, or GIF.`)
 return ''
}

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)

export function validateMenuDraft(value, { readyToExport = false, allowIncomplete = false } = {}) {
 const errors = []
 if (!record(value) || !Array.isArray(value.categories)) return { errors: ['Expected a JSON object with a categories array.'] }
 if (value.schemaVersion != null && value.schemaVersion !== 1) errors.push('This menu schema version is not supported. Expected version 1.')
 const flat = Object.hasOwn(value, 'items')
 if (flat && !Array.isArray(value.items)) return { errors: ['The top-level items field must be an array.'] }
 const restaurant = record(value.restaurant) ? value.restaurant : {}
 if (value.restaurant != null && !record(value.restaurant)) errors.push('Restaurant information must be an object.')
 const name = typeof restaurant.name === 'string' ? restaurant.name.trim() : ''
 if (readyToExport && !name) errors.push('Enter a restaurant name.')
 function currencyCode(input, context) {
  if (input == null || input === '') return null
  const code = typeof input === 'string' ? input.trim().toUpperCase() : ''
  if (!/^[A-Z]{3}$/.test(code)) {
   errors.push(`${context} must be a three-letter currency code, such as USD or EUR.`)
   return null
  }
  return code
 }
 const currency = Object.hasOwn(restaurant, 'currency') ? currencyCode(restaurant.currency, 'Restaurant currency') : 'USD'
 const coverImage = imagePath(restaurant.coverImage, 'Restaurant cover', errors)
 const categoryIds = new Set()
 const dishIds = new Set()
 const flatItems = new Map()
 if (flat) {
  value.items.forEach((item, index) => {
   if (!record(item) || typeof item.category !== 'string') {
    errors.push(`Item ${index + 1} must specify a category ID.`)
    return
   }
   if (!flatItems.has(item.category)) flatItems.set(item.category, [])
   flatItems.get(item.category).push(item)
  })
 }
 function readId(raw, seen, context, kind) {
  const id = raw == null ? newMenuId(kind) : raw
  if (typeof id !== 'string' || !idPattern.test(id)) errors.push(`${context} has an invalid ID. Use letters, numbers, hyphens or underscores, starting with a letter or number.`)
  else if (seen.has(id)) errors.push(`${context} reuses the ID "${id}". IDs must be unique.`)
  seen.add(id)
  return id
 }
 const text = (input, context, required = false) => {
  if (input != null && typeof input !== 'string') errors.push(`${context} must be text.`)
  const output = typeof input === 'string' ? input.trim() : ''
  if (required && !output) errors.push(`${context} is required.`)
  return output
 }
 function textList(input, context) {
  if (input == null) return []
  if (!Array.isArray(input)) {
   errors.push(`${context} must be a list of text values.`)
   return []
  }
  return input.map(entry => text(entry, context)).filter(Boolean)
 }
 const reviewNotes = textList(value.reviewNotes, 'Menu review notes')
 const requireNames = readyToExport || !allowIncomplete
 const categories = value.categories.flatMap((category, index) => {
  const context = `Category ${index + 1}`
  if (!record(category)) { errors.push(`${context} must be an object.`); return [] }
  const id = readId(category.id, categoryIds, context, 'category')
  const categoryName = text(category.name, `${context} name`, requireNames)
  const list = flat ? (flatItems.get(id) ?? []) : category.items
  if (!Array.isArray(list)) { errors.push(`${context} must have an items array.`); return [] }
  if (readyToExport && !list.length) errors.push(`Add at least one item to ${categoryName || context}.`)
  const items = list.flatMap((item, itemIndex) => {
   const itemContext = `${categoryName || context}, item ${itemIndex + 1}`
   if (!record(item)) { errors.push(`${itemContext} must be an object.`); return [] }
   const dishId = readId(item.id, dishIds, itemContext, 'dish')
   const dishName = text(item.name, `${itemContext} name`, requireNames)
   const price = item.price == null || item.price === '' ? null : item.price
   if (price === null ? readyToExport : !Number.isFinite(price) || price < 0) errors.push(`${itemContext} (${dishName || 'unnamed'}) needs a non-negative numeric price.`)
   const itemCurrency = currencyCode(item.currency, `${itemContext} currency`)
   if (readyToExport && !itemCurrency && !currency) errors.push(`${itemContext} (${dishName || 'unnamed'}) needs a currency.`)
   const suppliedImage = item.image ?? (typeof dishId === 'string' && dishThumbnail(dishId) ? dishAsset(dishId) : item.displayImageUrl ?? item.imagePath)
   return [{
    id: dishId, name: dishName, nameZh: text(item.nameZh, `${itemContext} translated name`),
    description: text(item.description, `${itemContext} description`),
    descriptionZh: text(item.descriptionZh, `${itemContext} translated description`),
    price, currency: itemCurrency, image: imagePath(suppliedImage, itemContext, errors),
    dietaryInformation: textList(item.dietaryInformation, `${itemContext} dietary information`),
    reviewNotes: textList(item.reviewNotes, `${itemContext} review notes`),
    recommended: item.recommended === true,
    ingredientTags: Array.isArray(item.ingredientTags) ? item.ingredientTags.filter(tag => typeof tag === 'string') : getIngredientTags(dishId),
   }]
  })
  return [{ id, name: categoryName, description: text(category.description, `${context} description`), reviewNotes: textList(category.reviewNotes, `${context} review notes`), items }]
 })
 for (const id of flatItems.keys()) if (!categoryIds.has(id)) errors.push(`Items refer to the unknown category "${id}".`)
 if (readyToExport && !categories.length) errors.push('Add at least one category.')
 return errors.length ? { errors } : { errors, draft: { schemaVersion: 1, restaurant: { name, coverImage, currency }, categories, reviewNotes } }
}

export function previewMenu(draft) {
 const rawCurrency = draft.restaurant.currency
 const defaultCurrency = rawCurrency === undefined ? 'USD' : rawCurrency ? rawCurrency.trim().toUpperCase() : null
 return {
  restaurant: { ...draft.restaurant, coverImage: resolveMenuImage(draft.restaurant.coverImage) },
  categories: draft.categories.map(category => ({
   ...category, name: category.name.trim() || 'Untitled category',
   items: category.items.map(item => ({
    ...item, name: item.name.trim() || 'Untitled item',
    image: resolveMenuImage(item.image), price: Number.isFinite(item.price) && item.price >= 0 ? item.price : null,
    currency: item.currency?.trim().toUpperCase() || defaultCurrency,
   })),
  })),
 }
}
