import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages serves the app from /<repo-name>/. The deploy workflow sets
// BASE_PATH; locally the app is served from the root.
const base = process.env.BASE_PATH ?? '/'

// https://vite.dev/config/
export default defineConfig({
  base,
  // The WebAssembly WebP encoder must not be pre-bundled by Vite (see @jsquash docs).
  optimizeDeps: {
    exclude: ['@jsquash/webp'],
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // Own service worker (src/sw.ts) so push notifications can be added later.
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      injectManifest: {
        // Cache only the app shell. Data is always fetched fresh from the network.
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,woff2}'],
      },
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Fammis',
        short_name: 'Fammis',
        description: 'Familjens recept, veckoplan och uppgifter',
        lang: 'sv',
        start_url: '.',
        scope: '.',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#ffffff',
        theme_color: '#0f766e',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
})
