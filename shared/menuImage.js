export const menuImageLimit = 3 * 1024 * 1024
export const menuBatchSize = 3
export const menuImageLimitMessage = 'Choose a menu image no larger than 3 MB.'

export function menuImageMime(header) {
 const startsWith = (signature, offset = 0) => signature.every((byte, index) => header[index + offset] === byte)
 if (startsWith([255, 216, 255])) return 'image/jpeg'
 if (startsWith([137, 80, 78, 71, 13, 10, 26, 10])) return 'image/png'
 if (startsWith([82, 73, 70, 70]) && startsWith([87, 69, 66, 80], 8) && startsWith([86, 80, 56], 12)
  && [32, 76, 88].includes(header[15])) return 'image/webp'
 return null
}
