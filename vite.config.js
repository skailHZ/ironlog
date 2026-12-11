import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// base = имя репозитория на GitHub Pages
export default defineConfig({
  base: '/ironlog/',
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icon-192.png', 'apple-touch-icon.png', 'push-sw.js'],
      manifest: {
        name: 'IronLog — дневник силы и армрестлинга',
        short_name: 'IronLog',
        lang: 'ru',
        start_url: '/ironlog/',
        scope: '/ironlog/',
        display: 'standalone',
        background_color: '#111114',
        theme_color: '#17171b',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        importScripts: ['push-sw.js'],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,glb,wasm}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        globIgnores: ['**/assets/draco_*', '**/ocr/**'],
        navigateFallbackDenylist: [/^\/ironlog\/.*\.json$/],
        runtimeCaching: [
          { urlPattern: /\/ocr\//, handler: 'CacheFirst', options: { cacheName: 'ocr', expiration: { maxEntries: 10 } } },
          
          { urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/, handler: 'CacheFirst', options: { cacheName: 'fonts', expiration: { maxEntries: 20, maxAgeSeconds: 31536000 } } },
        ],
      },
    }),
  ],
});
