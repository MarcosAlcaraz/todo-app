import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Admin panel (A-015): served on its own origin, /api reaches the same API through its proxy.
export default defineConfig({
  plugins: [react()],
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
    port: 5174,
    strictPort: true,
    proxy: {
      '/api': 'http://127.0.0.1:3000',
    },
  },
  preview: {
    host: '127.0.0.1',
    port: 5174,
    strictPort: true,
  },
});
