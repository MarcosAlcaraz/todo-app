import { expect, test } from '@playwright/test';

test.describe('registration', () => {
  test.use({ locale: 'es-MX' });

  test('AC-20.1.1 a new user registers, lands on the task list and is a plain user', async ({
    page,
  }) => {
    const username = `e2e.${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

    await page.goto('/register');
    await page.getByLabel('Usuario').fill(username);
    await page.getByLabel('Contraseña').fill('correct horse battery staple');
    // Turnstile test keys (D-007) always pass. The widget writes its token into a hidden input
    // inside the container (no iframe with the test keys); wait for that token before submitting.
    await expect(
      page.locator('[data-testid="turnstile"] input[name="cf-turnstile-response"]'),
    ).not.toHaveValue('', {
      timeout: 30_000,
    });
    await page.getByRole('button', { name: 'Registrarme' }).click();

    // mvp-welcome: a first-time user sees the one-time welcome (AC-60.1.1) before the task list.
    const welcome = page.getByTestId('welcome');
    await expect(welcome).toBeVisible();

    // The session cookie is always `Secure` (routes.ts). WebKit does not store Secure cookies served
    // over plain http://127.0.0.1, so the cookie-backed steps (dismissing the welcome, GET /me) run on
    // Chromium only; the cookie flags themselves are covered by the API cmd tests (AC-20.2.1).
    if (test.info().project.name.startsWith('web-mobile-webkit')) return;

    await welcome.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByTestId('task-list-home')).toBeVisible();

    const res = await page.request.get('/api/v1/me');
    expect(res.status()).toBe(200);
    const body = (await res.json()) as { user: { username: string; role: string } };
    expect(body.user).toMatchObject({ username, role: 'user' });
  });
});
