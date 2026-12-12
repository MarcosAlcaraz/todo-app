import { expect, test, type Page } from '@playwright/test';
import { registerNewUser } from './helpers';

/**
 * Chromium headless cannot talk to FCM, so the permission prompt and `PushManager.subscribe`
 * are simulated; the `POST /api/v1/push/subscriptions` request that follows is real.
 */
async function simulatePush(page: Page, permission: 'default' | 'granted', id: string) {
  await page.addInitScript(
    ({ initial, endpointId }) => {
      const w = window as unknown as { __permissionRequests: number };
      w.__permissionRequests = 0;
      let state: NotificationPermission = initial;
      Object.defineProperty(Notification, 'permission', { get: () => state, configurable: true });
      Notification.requestPermission = () => {
        w.__permissionRequests += 1;
        state = 'granted';
        return Promise.resolve(state);
      };
      const b64url = (n: number, fill: number) =>
        btoa(String.fromCharCode(...new Uint8Array(n).fill(fill)))
          .replace(/\+/g, '-')
          .replace(/\//g, '_')
          .replace(/=+$/, '');
      PushManager.prototype.subscribe = () =>
        Promise.resolve({
          endpoint: `https://push.example.test/e2e-${endpointId}`,
          toJSON: () => ({
            endpoint: `https://push.example.test/e2e-${endpointId}`,
            keys: { p256dh: b64url(65, 4), auth: b64url(16, 9) },
          }),
        } as unknown as PushSubscription);
    },
    { initial: permission, endpointId: id },
  );
}

const permissionRequests = (page: Page) =>
  page.evaluate(() => (window as unknown as { __permissionRequests: number }).__permissionRequests);

async function addTask(page: Page, title: string) {
  const field = page.getByLabel('Agregar una tarea');
  await field.fill(title);
  await field.press('Enter');
  await expect(page.getByRole('button', { name: `Editar «${title}»` })).toBeVisible();
}

test.describe('pwa reminders', () => {
  test.use({ locale: 'es-MX' });

  test.beforeEach(() => {});

  test('AC-60.3.1 asks for notification permission when the first reminder is set, not before', async ({
    page,
  }) => {
    await simulatePush(page, 'default', `a-${Date.now()}`);
    await registerNewUser(page);
    await addTask(page, 'Llamar al banco');
    await page.getByRole('button', { name: 'Editar «Llamar al banco»' }).click();
    const form = page.getByRole('form', { name: 'Recordatorio' });
    await expect(form).toBeVisible();
    expect(await permissionRequests(page)).toBe(0);

    await form.getByLabel('Fecha y hora del recordatorio').fill('2099-01-01T09:30');
    await form.getByRole('button', { name: 'Guardar recordatorio' }).click();
    await expect(page.getByLabel(/^Recordatorio:/)).toBeVisible();
    expect(await permissionRequests(page)).toBe(1);
  });

  test('AC-60.3.2 with permission granted the subscription is saved through the API', async ({
    page,
  }) => {
    const id = `b-${Date.now()}`;
    await simulatePush(page, 'granted', id);
    await registerNewUser(page);
    await addTask(page, 'Pagar la renta');
    await page.getByRole('button', { name: 'Editar «Pagar la renta»' }).click();
    const form = page.getByRole('form', { name: 'Recordatorio' });
    await form.getByLabel('Fecha y hora del recordatorio').fill('2099-01-01T09:30');

    const saved = page.waitForResponse(
      (r) => r.url().endsWith('/api/v1/push/subscriptions') && r.request().method() === 'POST',
    );
    await form.getByRole('button', { name: 'Guardar recordatorio' }).click();
    const response = await saved;

    expect(response.status()).toBe(201);
    const body = response.request().postDataJSON() as {
      endpoint: string;
      keys: { p256dh: string; auth: string };
    };
    expect(body.endpoint).toBe(`https://push.example.test/e2e-${id}`);
    expect(body.keys.p256dh).toBeTruthy();
    expect(body.keys.auth).toBeTruthy();
    expect(await permissionRequests(page)).toBe(0);

    await page.reload();
    await expect(page.getByLabel(/^Recordatorio:/)).toBeVisible();
  });
});
