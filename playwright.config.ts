import { generateKeyPairSync } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';

// e2e suites live in e2e/<app>/. Browsers per A-028: desktop Chromium plus emulated
// touch phones (Pixel on Chromium, iPhone on WebKit).
// The API (and its database) must be up for flows that hit /api; the dev servers proxy /api to :3000.
const isCI = Boolean(process.env.CI);

// Throwaway VAPID pair (prime256v1, base64url) for the e2e API only; never a real secret.
function throwawayVapid() {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = privateKey.export({ format: 'jwk' });
  const publicKey = Buffer.concat([
    Buffer.from([4]),
    Buffer.from(jwk.x!, 'base64url'),
    Buffer.from(jwk.y!, 'base64url'),
  ]).toString('base64url');
  return { publicKey, privateKey: jwk.d! };
}
const vapid =
  process.env.E2E_VAPID_PUBLIC_KEY && process.env.E2E_VAPID_PRIVATE_KEY
    ? { publicKey: process.env.E2E_VAPID_PUBLIC_KEY, privateKey: process.env.E2E_VAPID_PRIVATE_KEY }
    : throwawayVapid();

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'web-desktop',
      testDir: './e2e/web',
      testIgnore: 'pwa-*.spec.ts',
      use: { ...devices['Desktop Chrome'], baseURL: 'http://127.0.0.1:5183' },
    },
    {
      name: 'web-mobile-chromium',
      testDir: './e2e/web',
      testIgnore: 'pwa-*.spec.ts',
      use: { ...devices['Pixel 7'], baseURL: 'http://127.0.0.1:5183' },
    },
    {
      name: 'web-mobile-webkit',
      testDir: './e2e/web',
      testIgnore: 'pwa-*.spec.ts',
      use: { ...devices['iPhone 15'], baseURL: 'http://127.0.0.1:5183' },
    },
    {
      // Service Workers only exist in the build, so PWA specs run against `vite preview` (4173).
      name: 'web-pwa',
      testDir: './e2e/web',
      testMatch: 'pwa-*.spec.ts',
      use: { ...devices['Desktop Chrome'], baseURL: 'http://127.0.0.1:4173' },
    },
    {
      name: 'admin-desktop',
      testDir: './e2e/admin',
      use: { ...devices['Desktop Chrome'], baseURL: 'http://127.0.0.1:5174' },
    },
  ],
  webServer: [
    {
      // Cloudflare's public always-pass Turnstile test secret (D-007); not a real secret.
      // Local defaults match docker-compose.yml / .env.example; CI overrides via DATABASE_URL.
      command: 'pnpm --filter @todo/api exec tsx src/server.ts',
      url: 'http://127.0.0.1:3000/api/v1/health',
      reuseExistingServer: !isCI,
      timeout: 120_000,
      env: {
        PORT: '3000',
        HOST: '127.0.0.1',
        DATABASE_URL:
          process.env.DATABASE_URL ?? 'postgres://todo:todo_dev_password@localhost:5432/todo',
        SESSION_SECRET: process.env.SESSION_SECRET ?? 'e2e-session-secret-not-for-production',
        TOKEN_SECRET: process.env.TOKEN_SECRET ?? 'e2e-token-secret-not-for-production',
        // Throwaway e2e-only AES-256 key (32 bytes, base64); not a real secret.
        DATA_ENCRYPTION_KEY:
          process.env.DATA_ENCRYPTION_KEY ?? Buffer.alloc(32, 7).toString('base64'),
        TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
        PUBLIC_ORIGINS:
          'http://127.0.0.1:5183,http://localhost:5183,http://127.0.0.1:5174,http://localhost:5174,http://127.0.0.1:4173',
        VAPID_PUBLIC_KEY: vapid.publicKey,
        VAPID_PRIVATE_KEY: vapid.privateKey,
        VAPID_SUBJECT: 'mailto:e2e@example.test',
        // First administrator for the admin panel e2e (test-only credentials that meet the policy).
        ADMIN_USERNAME: 'e2e.admin',
        ADMIN_PASSWORD: 'e2e-admin-passphrase-2026',
        NODE_ENV: 'test',
      },
    },
    {
      command: 'pnpm --filter @todo/web dev',
      url: 'http://127.0.0.1:5183',
      reuseExistingServer: !isCI,
      timeout: 120_000,
      // Cloudflare's public always-pass Turnstile test site key (D-007).
      env: { VITE_TURNSTILE_SITE_KEY: '1x00000000000000000000AA' },
    },
    {
      command: 'pnpm --filter @todo/web build && pnpm --filter @todo/web preview',
      url: 'http://127.0.0.1:4173',
      reuseExistingServer: !isCI,
      timeout: 180_000,
      env: { VITE_TURNSTILE_SITE_KEY: '1x00000000000000000000AA' },
    },
    {
      command: 'pnpm --filter @todo/admin dev',
      url: 'http://127.0.0.1:5174',
      reuseExistingServer: !isCI,
      timeout: 120_000,
    },
  ],
});
