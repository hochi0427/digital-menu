import sharp from 'sharp'
import { menuImageLimit } from '../shared/menuImage.js'

const inputOptions = { limitInputPixels: 14_000_000 }
const maxPageCropBytes = 512 * 1024

export async function openMenuPhotoPage(image) {
 try {
  const url = image.url
  let buffer = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
  let { width, height, orientation } = await sharp(buffer, inputOptions).metadata()
  if (!width || !height || width * height > inputOptions.limitInputPixels) return null
  if (orientation > 1) {
   const normalized = await sharp(buffer, inputOptions).autoOrient()
    .resize(2400, 2400, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 82 }).toBuffer({ resolveWithObject: true })
   if (normalized.data.length >= menuImageLimit) return null
   buffer = normalized.data
   width = normalized.info.width
   height = normalized.info.height
   image.url = `data:image/jpeg;base64,${buffer.toString('base64')}`
  }
  return { buffer, width, height }
 } catch {
  return null
 }
}

function cropRegion(box, page) {
 if (!Array.isArray(box) || box.length !== 4 || !box.every(value => Number.isInteger(value) && value >= 0 && value <= 1000)) return null
 const [x1, y1, x2, y2] = box
 const left = Math.floor(x1 * page.width / 1000)
 const top = Math.floor(y1 * page.height / 1000)
 const width = Math.ceil(x2 * page.width / 1000) - left
 const height = Math.ceil(y2 * page.height / 1000) - top
 if (width < 32 || height < 32 || width * height > page.width * page.height * 0.9) return null
 return { left, top, width, height }
}

function cropOverlap(a, b) {
 const width = Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left))
 const height = Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top))
 return width * height / Math.min(a.width * a.height, b.width * b.height)
}

export async function attachMenuDishPhotos(page, candidates, signal) {
 if (!page || !candidates.length) return
 const crops = candidates.flatMap(({ item, box }) => {
  const region = cropRegion(box, page)
  return region ? [{ item, region }] : []
 })
 const distinct = crops.filter(crop => !crops.some(other => other !== crop && cropOverlap(crop.region, other.region) >= 0.8))
 const perCropBytes = Math.min(64 * 1024, Math.floor(maxPageCropBytes / distinct.length))
 for (const { item, region } of distinct) {
  signal?.throwIfAborted()
  try {
   for (const [size, quality] of [[512, 78], [320, 70], [224, 60], [144, 55]]) {
    const photo = await sharp(page.buffer, inputOptions).extract(region)
     .resize(size, size, { fit: 'inside', withoutEnlargement: true })
     .flatten({ background: '#fff' }).jpeg({ quality }).toBuffer()
    signal?.throwIfAborted()
    if (photo.length > perCropBytes) continue
    item.image = `data:image/jpeg;base64,${photo.toString('base64')}`
    break
   }
  } catch {
   signal?.throwIfAborted()
  }
 }
}
