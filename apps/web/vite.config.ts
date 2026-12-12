import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Same-origin API (D-001): in dev, /api is proxied to the Fastify API on :3000.
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      injectRegister: false,
      manifest: {
        name: "It's Done - ToDo",
        short_name: "It's Done",
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#f5f5f7',
        background_color: '#f5f5f7',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      injectManifest: {
        // Inter latin subsets too, so the font is there offline (other scripts load on demand).
        globPatterns: ['**/*.{js,css,html,png,svg,ico,webmanifest}', '**/inter-latin-*.woff2'],
      },
    }),
  ],
  resolve: {
    // Exact match only, so `@todo/shared/styles.css` resolves through the package exports.
    alias: [
      {
        find: /^@todo\/shared$/,
        replacement: fileURLToPath(new URL('../../packages/shared/src/index.ts', import.meta.url)),
      },
    ],
  },
  server: {
    host: '127.0.0.1',
    port: 5183,
    strictPort: true,
    proxy: {
      '/api': 'http://127.0.0.1:3000',
    },
  },
  // Service Workers only exist in the build, so PWA checks run against `vite preview` (4173).
  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
    proxy: {
      '/api': 'http://127.0.0.1:3000',
    },
  },
});
