const currencyNames = new Intl.DisplayNames(['en'], { type: 'currency' })
const supported = Intl.supportedValuesOf?.('currency') ?? ['AUD', 'BRL', 'CAD', 'CHF', 'CNY', 'EUR', 'GBP', 'HKD', 'INR', 'JPY', 'KRW', 'MXN', 'NZD', 'SGD', 'TWD', 'USD']
const formatters = new Map()
const plainNumber = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 })

export const currencyOptions = supported.map(code => ({ code, name: currencyNames.of(code) }))
export const defaultMenuCurrency = 'USD'

export function formatMenuPrice(amount, currency = 'USD') {
 if (!Number.isFinite(amount)) return 'Price not set'
 if (!currency || !/^[A-Z]{3}$/.test(currency)) return plainNumber.format(amount)
 if (!formatters.has(currency)) formatters.set(currency, new Intl.NumberFormat('en-US', { style: 'currency', currency }))
 return formatters.get(currency).format(amount)
}

export function applyMenuCurrency(draft, currency) {
 const previous = draft.restaurant.currency === undefined ? 'USD' : draft.restaurant.currency
 if (previous === currency) return
 draft.restaurant.currency = currency
 if (!currency) return
 for (const category of draft.categories) {
  for (const item of category.items) item.currency = null
 }
}
