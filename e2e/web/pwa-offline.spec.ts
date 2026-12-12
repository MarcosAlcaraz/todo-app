import { expect, test } from '@playwright/test';
import { registerNewUser } from './helpers';

test.describe('pwa offline', () => {
  test.use({ locale: 'es-MX' });

  test.beforeEach(() => {});

  test('AC-60.2.2 reloading without a connection opens the app with the offline notice', async ({
    page,
    context,
  }) => {
    await registerNewUser(page);

    // The Service Worker must be active and controlling the page before going offline.
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

    await context.setOffline(true);
    await page.reload();

    // The app shell came from the precache, not the browser's error page.
    await expect(page.locator('#root')).not.toBeEmpty();
    await expect(page.getByRole('status').filter({ hasText: 'Sin conexión' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: "It's Done - ToDo" })).toBeVisible();
  });
});
