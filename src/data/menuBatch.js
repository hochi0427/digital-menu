export function makeMenuBatches(pages, completed) {
 const batches = []
 for (const [index, page] of pages.entries()) {
  const status = completed.has(page.id) ? 'complete' : 'waiting'
  const method = page.text ? 'text' : 'vision'
  batches.push({ pages: [page], first: index + 1, status, method, error: '' })
 }
 return batches
}

const normalize = value => String(value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()

export function mergeMenuPages(menus, unit = 'page') {
 const restaurant = { name: '', coverImage: '', currency: null }
 const categories = []
 const knownCategories = new Map()
 const dishesByCategory = new Map()
 const reviewNotes = []
 const currencies = new Set()
 const itemCurrencies = new Set()
 let namePage
 let hasUnknownCurrency = false

 for (const [index, menu] of menus.entries()) {
  const page = index + 1
  const { name, currency } = menu.restaurant
  if (name && !restaurant.name) {
   restaurant.name = name
   namePage = page
  } else if (name && normalize(name) !== normalize(restaurant.name)) {
   reviewNotes.push(`Restaurant name differs on ${unit}s ${namePage} and ${page}: “${restaurant.name}” and “${name}”. Confirm the correct name.`)
  }
  if (currency) currencies.add(currency)
  else if (menu.categories.some(category => category.items.some(item => Number.isFinite(item.price) && !item.currency))) hasUnknownCurrency = true
  for (const note of menu.reviewNotes ?? []) reviewNotes.push(`${unit === 'page' ? 'Page' : 'Section'} ${page}: ${note}`)

  for (const category of menu.categories) {
   const key = normalize(category.name)
   let entry = key && knownCategories.get(key)
   if (!entry) {
    const target = { ...category, items: [], reviewNotes: [] }
    entry = { target, descriptionPage: page }
    if (key) knownCategories.set(key, entry)
    categories.push(target)
    dishesByCategory.set(target, new Map())
   }
   const { target } = entry
   for (const note of category.reviewNotes ?? []) target.reviewNotes.push(`${unit === 'page' ? 'Page' : 'Section'} ${page}: ${note}`)
   if (!target.description && category.description) {
    target.description = category.description
    entry.descriptionPage = page
   } else if (category.description && normalize(target.description) !== normalize(category.description)) {
    target.reviewNotes.push(`Category description differs on ${unit}s ${entry.descriptionPage} and ${page}. The later text reads: “${category.description}”.`)
   }

   for (const dish of category.items) {
    const item = { ...dish, currency: dish.currency || currency || null, reviewNotes: (dish.reviewNotes ?? []).map(note => `${unit === 'page' ? 'Page' : 'Section'} ${page}: ${note}`) }
    if (item.currency) itemCurrencies.add(item.currency)
    const itemKey = normalize(item.name)
    const grouped = dishesByCategory.get(target)
    if (itemKey) {
     const group = grouped.get(itemKey) ?? []
     group.push({ item, page })
     grouped.set(itemKey, group)
    }
    target.items.push(item)
   }
  }
 }

 const allCurrencies = new Set([...currencies, ...itemCurrencies])
 if (allCurrencies.size > 1) reviewNotes.push(`${unit === 'page' ? 'Pages' : 'Sections'} list different currencies (${[...allCurrencies].join(', ')}). Explicit currencies were kept on their items; confirm a default if needed.`)
 if (currencies.size === 1 && allCurrencies.size === 1 && !hasUnknownCurrency) restaurant.currency = [...currencies][0]
 for (const groups of dishesByCategory.values()) {
  for (const group of groups.values()) {
   if (group.length < 2) continue
   const first = group[0].item
   const differs = group.some(({ item }) => item.price !== first.price || item.currency !== first.currency
    || normalize(item.description) !== normalize(first.description)
    || (item.dietaryInformation ?? []).join('\n') !== (first.dietaryInformation ?? []).join('\n'))
   const pages = [...new Set(group.map(entry => entry.page))]
   const location = pages.length === 1 ? `${unit} ${pages[0]}` : `${unit}s ${pages.join(', ')}`
   const note = differs
    ? `Same dish name on ${location} with different details. All versions were kept for review.`
    : `Possible duplicate on ${location}. All entries were kept for review.`
   for (const { item } of group) item.reviewNotes.push(note)
  }
 }
 return { schemaVersion: 1, restaurant, categories, reviewNotes }
}
