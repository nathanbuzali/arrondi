/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// La app vive en https://<usuario>.github.io/arrondi/ — por eso la "ruta base" es /arrondi/.
// Si el repositorio se llama distinto, cambia BASE_PATH en el workflow de GitHub.
const base = process.env.BASE_PATH ?? '/arrondi/'

export default defineConfig(({ command, isPreview }) => ({
  base: command === 'serve' && !isPreview ? '/' : base,
  define: { __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? '0.1.0') },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt', // nunca actualizar sola: mostramos "Hay una versión nueva — Actualizar"
      includeAssets: ['apple-touch-icon.png', 'favicon-64.png'],
      manifest: {
        name: 'Arrondi — mis gastos en París',
        short_name: 'Arrondi',
        description: 'Gastos del intercambio en París. Todo se guarda solo en este teléfono.',
        lang: 'es',
        theme_color: '#F3F1EC',
        background_color: '#F3F1EC',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: 'index.html',
      },
    }),
  ],
  test: {
    environment: 'node',
    setupFiles: ['fake-indexeddb/auto'],
  },
}))
