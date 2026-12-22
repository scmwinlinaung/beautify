/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { viteStaticCopy } from 'vite-plugin-static-copy';

const base = process.env.VITE_BASE || '/';

export default defineConfig({
  base,
  plugins: [
    react(),
    // Self-host the tasks-vision WASM so face tools work offline (MediaPipe's
    // default FilesetResolver points at jsdelivr, which breaks offline use).
    viteStaticCopy({
      targets: [
        {
          src: 'node_modules/@mediapipe/tasks-vision/wasm/*',
          dest: 'mediapipe/wasm',
        },
      ],
    }),
    VitePWA({
      strategies: 'generateSW',
      registerType: 'prompt',
      injectRegister: 'auto',
      includeAssets: ['favicon.png', 'icons/apple-touch-icon.png'],
      manifest: {
        id: './',
        name: 'Beautify — Photo Editor',
        short_name: 'Beautify',
        description:
          'Free mobile photo editor — filters, retouch, background removal. No account, no watermark.',
        start_url: '.',
        scope: '.',
        display: 'standalone',
        // minimal-ui fallback for odd display modes (small Android
        // browsers, some desktop installs).
        display_override: ['standalone', 'minimal-ui'],
        orientation: 'any',
        background_color: '#0F1115',
        theme_color: '#0F1115',
        lang: 'en',
        dir: 'ltr',
        categories: ['photo', 'graphics', 'utilities'],
        prefer_related_applications: false,
        shortcuts: [
          {
            name: 'Take a photo',
            short_name: 'Camera',
            description: 'Open the camera capture sheet',
            url: './?action=camera',
            icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }],
          },
        ],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/icon-maskable-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: 'icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Precache the app shell only — multi-MB model files must not enter it.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['**/models/**'],
        navigateFallback: base + 'index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: /\/models\/.*\.(task|tflite)$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'ml-models',
              expiration: { maxEntries: 4, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /\/mediapipe\/.*\.(wasm|js)$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'ml-wasm',
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
