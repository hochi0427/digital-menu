import { resolveMenuImage } from '../data/menu-draft'
import { menuImageMime } from '../../shared/menuImage'

function asDataUrl(blob) {
 return new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(reader.result)
  reader.onerror = () => reject(new Error('The image could not be read.'))
  reader.readAsDataURL(blob)
 })
}

export async function readMenuImage(file) {
 if (!file || !/^image\/(jpeg|png|webp|gif)$/.test(file.type)) throw new Error('Choose a JPG, PNG, WebP, or GIF image.')
 if (file.size > 5 * 1024 * 1024) throw new Error('Choose an image under 5 MB.')
 return asDataUrl(file)
}

export async function createMenuReference(file) {
 const header = new Uint8Array(await file.slice(0, 16).arrayBuffer())
 const type = menuImageMime(header)
 if (!type) throw new Error('The file contents do not match a supported JPG, PNG, or WEBP.')
 return URL.createObjectURL(new Blob([file], { type }))
}

async function portableImage(value) {
 if (!value || !/^(asset:|\/)/.test(value)) return value
 const response = await fetch(resolveMenuImage(value))
 if (!response.ok) throw new Error('One of the menu images could not be included. Replace it and try again.')
 const blob = await response.blob()
 if (!/^image\/(jpeg|png|webp|gif)$/.test(blob.type)) throw new Error('A local image path did not return a supported image. Replace it and try again.')
 return asDataUrl(blob)
}

export async function exportMenu(draft) {
 const copy = {
  ...draft,
  restaurant: { ...draft.restaurant, coverImage: await portableImage(draft.restaurant.coverImage) },
  categories: await Promise.all(draft.categories.map(async category => ({
   ...category,
   items: await Promise.all(category.items.map(async item => ({ ...item, image: await portableImage(item.image) }))),
  }))),
 }
 const file = new Blob([JSON.stringify(copy, null, 2)], { type: 'application/json' })
 const url = URL.createObjectURL(file)
 const link = document.createElement('a')
 link.href = url
 link.download = `${draft.restaurant.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'restaurant'}-menu.json`
 link.click()
 setTimeout(() => URL.revokeObjectURL(url), 1000)
}
