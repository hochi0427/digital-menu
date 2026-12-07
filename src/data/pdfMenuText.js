import { menuTextLimit } from '../../shared/menuText.js'

function rowsFor(items) {
 const rows = []
 for (const item of [...items].sort((left, right) => left.y - right.y || left.x - right.x)) {
  const row = rows.at(-1)
  if (row && Math.abs(row.y - item.y) <= Math.max(2, Math.min(row.height, item.height) * 0.3)) row.items.push(item)
  else rows.push({ y: item.y, height: item.height, items: [item] })
 }
 return rows
}

function lineFor(row) {
 const items = [...row.items].sort((left, right) => left.x - right.x)
 return items.map((item, index) => {
  const previous = items[index - 1]
  const gap = previous ? item.x - previous.x - previous.width : 0
  if (!previous) return item.text
  return (gap > row.height * 1.7 ? ' | ' : gap > row.height * 0.12 ? ' ' : '') + item.text
 }).join('').replace(/[ \t]+/g, ' ').trim()
}

export function reconstructMenuText(items, width) {
 const rows = rowsFor(items)
 const characters = items.reduce((count, item) => count + (item.text.match(/[\p{L}\p{N}]/gu)?.length ?? 0), 0)
 if (characters < 60 || rows.length < 4 || items.some(item => item.complex || /[\uFFFD\uE000-\uF8FF]/u.test(item.text))) return ''
 const cuts = [0.36, 0.42, 0.48, 0.54, 0.6, 0.66].map(fraction => width * fraction)
 const candidates = cuts.map(cut => {
  const classified = rows.map(row => {
   const left = row.items.filter(item => item.x + item.width <= cut - 7)
   const right = row.items.filter(item => item.x >= cut + 7)
   const rightWords = right.some(item => /\p{L}{2}/u.test(item.text) && !/^\s*(?:[A-Z]{3}\s*)?[$€£¥]?\s*[\d.,]+\s*(?:[A-Z]{3})?\s*$/u.test(item.text))
   return { row, left, right, crosses: left.length + right.length < row.items.length, rightWords }
  })
  const paired = classified.filter(entry => !entry.crosses && entry.left.length && entry.rightWords).length
  return { classified, paired, distance: Math.abs(cut - width / 2) }
 }).sort((left, right) => right.paired - left.paired || left.distance - right.distance)
 const best = candidates[0]
 let text
 if (best?.paired >= 2) {
  const first = best.classified.findIndex(entry => !entry.crosses && entry.left.length && entry.rightWords)
  const body = best.classified.slice(first)
  if (body.some(entry => entry.crosses)) return ''
  const left = body.filter(entry => entry.left.length).map(entry => lineFor({ ...entry.row, items: entry.left }))
  const right = body.filter(entry => entry.right.length).map(entry => lineFor({ ...entry.row, items: entry.right }))
  text = [...rows.slice(0, first).map(lineFor), '[Left column]', ...left, '[Right column]', ...right].join('\n')
 } else {
  if (best?.paired === 1) return ''
  text = rows.map(lineFor).join('\n')
 }
 return new TextEncoder().encode(text).length <= menuTextLimit ? text : ''
}
