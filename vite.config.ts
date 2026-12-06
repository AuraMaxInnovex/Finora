import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * Two builds from one codebase:
 *  - `npm run build`           → the website (clean URLs, PWA service worker) for Vercel.
 *  - `npm run build:artifact`  → a Claude artifact (relative paths, #hash routes, no service worker).
 */
export default defineConfig(({ mode }) => ({
  base: mode === 'artifact' ? './' : '/',
  define: mode === 'artifact' ? { 'import.meta.env.VITE_ROUTER': JSON.stringify('hash') } : {},
  build: { outDir: mode === 'artifact' ? 'dist-artifact' : 'dist', assetsInlineLimit: 4096 },
  plugins: [
    react(),
    mode !== 'artifact' && VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'FINORA – Your Money, Your Plans',
        short_name: 'FINORA',
        description: 'Personal finance planner with a daily budget rollover calendar, live balance and savings goals.',
        theme_color: '#0d1226',
        background_color: '#0a0e1f',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        orientation: 'any',
        categories: ['finance', 'productivity'],
        icons: [
          { src: '/icons/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ],
        shortcuts: [
          { name: 'Add expense', url: '/?add=expense', icons: [{ src: '/icons/pwa-192.png', sizes: '192x192' }] },
          { name: 'Calendar', url: '/calendar', icons: [{ src: '/icons/pwa-192.png', sizes: '192x192' }] }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: '/index.html',
        // Never cache Supabase API traffic: financial data must come from the database or the app's own offline queue.
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true
      }
    })
  ].filter(Boolean),
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.ts', 'tests/db/**/*.test.ts'],
    testTimeout: 30000
  }
}) as any);
