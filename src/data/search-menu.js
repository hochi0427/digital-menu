const normalize = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase().trim()

export function searchCategories(categories, query, filters = []) {
 const terms = normalize(query).split(/\s+/).filter(Boolean)
 if (!terms.length && !filters.length) return categories
 return categories.map(category => ({
  ...category,
  items: category.items.filter(item => {
   const text = normalize([item.name, item.nameZh, item.description, item.descriptionZh, category.name].join(' '))
   const matchesSearch = terms.every(term => text.includes(term))
   const matchesFilters = !filters.length || filters.some(filter => item.ingredientTags?.includes(filter))
   return matchesSearch && matchesFilters
  }),
 })).filter(category => category.items.length > 0)
}
