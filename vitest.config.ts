import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const shared = fileURLToPath(new URL('./packages/shared/src/index.ts', import.meta.url));
const frontendSetup = fileURLToPath(new URL('./vitest.setup.frontend.ts', import.meta.url));

// One `vitest run` from the root runs every workspace project. e2e (Playwright) lives in e2e/.
export default defineConfig({
  resolve: { alias: { '@todo/shared': shared } },
  test: {
    passWithNoTests: false,
    projects: [
      {
        resolve: { alias: { '@todo/shared': shared } },
        test: {
          name: 'api',
          root: './apps/api',
          environment: 'node',
          include: ['test/**/*.test.ts', 'src/**/*.test.ts'],
        },
      },
      {
        test: {
          name: 'shared',
          root: './packages/shared',
          environment: 'node',
          include: ['test/**/*.test.ts', 'src/**/*.test.ts'],
        },
      },
      {
        plugins: [react()],
        resolve: { alias: { '@todo/shared': shared } },
        test: {
          name: 'web',
          root: './apps/web',
          environment: 'jsdom',
          include: ['src/**/*.test.{ts,tsx}'],
          setupFiles: [frontendSetup],
        },
      },
      {
        plugins: [react()],
        resolve: { alias: { '@todo/shared': shared } },
        test: {
          name: 'admin',
          root: './apps/admin',
          environment: 'jsdom',
          include: ['src/**/*.test.{ts,tsx}'],
          setupFiles: [frontendSetup],
        },
      },
      {
        resolve: { alias: { '@todo/shared': shared } },
        test: {
          name: 'mobile',
          root: './apps/mobile',
          environment: 'node',
          include: ['src/**/*.test.ts'],
        },
      },
    ],
  },
});
