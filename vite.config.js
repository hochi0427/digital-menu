import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import { pdfAssets } from './pdf-assets.config.js'

const proxy = { '/api': { target: 'http://127.0.0.1:3001', changeOrigin: false } }

// https://vite.dev/config/
export default defineConfig({
  server: {
    proxy,
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/server/**'] },
  },
  preview: { proxy },
  plugins: [
    vue(),
    vueDevTools(),
    pdfAssets(),
  ],
  base: '/digital-menu/',
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
