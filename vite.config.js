import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import { parseEnv } from 'node:util'

import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import { pdfAssets } from './pdf-assets.config.js'

const proxy = { '/api': { target: 'http://127.0.0.1:3001', changeOrigin: false } }
const projectRoot = fileURLToPath(new URL('.', import.meta.url))

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  define: mode === 'github-pages' ? {
    'import.meta.env.VITE_MENU_API_URL': JSON.stringify(
      loadEnv(mode, projectRoot).VITE_MENU_API_URL ||
      parseEnv(readFileSync(new URL('./.env.production', import.meta.url), 'utf8')).VITE_MENU_API_URL ||
      '',
    ),
  } : {},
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
}))
