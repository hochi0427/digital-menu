const fixes = [
 [/^Restaurant name not found\./i, 'Enter the restaurant name.'],
 [/^Category name was not found\./i, 'Name this category.'],
 [/^Dish name is missing or unreadable\./i, 'Check the original and enter the dish name.'],
 [/^Price is missing or unreadable\./i, 'Check the original and enter the price.'],
 [/^Currency is not confirmed\./i, 'Confirm the default or item currency.'],
 [/^No readable dish names/i, 'Check the original page and add any missing dishes.'],
 [/^Possible duplicate/i, 'Compare the matching dishes and remove only true duplicates.'],
 [/^Same dish name/i, 'Compare the prices and descriptions; keep distinct versions.'],
 [/^Restaurant name differs/i, 'Confirm which restaurant name is correct.'],
 [/^Category description differs/i, 'Compare the category descriptions and keep the correct one.'],
 [/^(?:Pages|Sections) list different currencies/i, 'Check the currency on each affected dish.'],
 [/^This page was extracted in sections/i, 'Check for repeated or incomplete dishes at section boundaries.'],
]

export function reviewSuggestion(note) {
 const raw = note.trim()
 const [, source = '', detail = raw] = raw.match(/^((?:(?:Page|Section) \d+: )+)(.*)$/s) ?? []
 const replacement = fixes.find(([pattern]) => pattern.test(detail))?.[1]
 if (replacement) return source + replacement
 if (detail.length <= 145) return `${source}Check the original: ${detail}`
 const short = detail.slice(0, 140).replace(/\s+\S*$/, '')
 return `${source}Check the original: ${short}…`
}
