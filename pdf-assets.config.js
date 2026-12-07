import { createReadStream, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export function pdfAssets() {
 const packageUrl = new URL('./', import.meta.resolve('pdfjs-dist/package.json'))
 const assets = new Map()
 for (const directory of ['cmaps', 'iccs', 'standard_fonts', 'wasm']) {
  const folder = new URL(`${directory}/`, packageUrl)
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
   if (entry.isFile()) assets.set(`pdf-assets/${directory}/${entry.name}`, fileURLToPath(new URL(entry.name, folder)))
  }
 }
 assets.set('pdf-assets/LICENSE', fileURLToPath(new URL('LICENSE', packageUrl)))
 return {
  name: 'menu-pdf-assets',
  configureServer(server) {
   server.middlewares.use((request, response, next) => {
    const path = request.url?.split('?')[0]
    const base = server.config.base
    const file = path?.startsWith(base) && assets.get(path.slice(base.length))
    if (!file || !['GET', 'HEAD'].includes(request.method)) return next()
    response.setHeader('Content-Type', file.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream')
    if (request.method === 'HEAD') return response.end()
    const stream = createReadStream(file)
    stream.on('error', () => response.destroy())
    stream.pipe(response)
   })
  },
  generateBundle() {
   for (const [fileName, file] of assets) this.emitFile({ type: 'asset', fileName, source: readFileSync(file) })
  },
 }
}
