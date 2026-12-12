import { expect, test, type Page } from '@playwright/test';

const PASSWORD = 'correct horse battery staple';

async function register(page: Page, username: string) {
  await page.goto('/register');
  await page.getByLabel('Usuario').fill(username);
  await page.getByLabel('Contraseña').fill(PASSWORD);
  // Turnstile test keys (D-007) always pass; wait for the token before submitting.
  await expect(
    page.locator('[data-testid="turnstile"] input[name="cf-turnstile-response"]'),
  ).not.toHaveValue('', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Registrarme' }).click();
}

async function login(page: Page, username: string) {
  await page.goto('/login');
  await page.getByLabel('Usuario').fill(username);
  await page.getByLabel('Contraseña').fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

test.describe('one-time welcome', () => {
  test.use({ locale: 'es-MX' });

  test('AC-60.1.1 a new user sees the welcome with text, repo link and Continuar', async ({
    page,
  }) => {
    const username = `e2e.${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    await register(page, username);

    const welcome = page.getByTestId('welcome');
    await expect(welcome).toBeVisible();
    await expect(welcome).toContainText('proyecto de Fernando Alcaraz');
    await expect(welcome.getByRole('link')).toHaveAttribute(
      'href',
      'https://github.com/MarcosAlcaraz/todo-app',
    );
    await expect(welcome.getByRole('button', { name: 'Continuar' })).toBeVisible();
  });

  test('AC-60.1.2 after Continuar the welcome never returns, even after logout or in a new browser', async ({
    page,
    browser,
  }, testInfo) => {
    // The session cookie is `Secure`; WebKit drops it over http, so POST /me/welcome/dismiss
    // (authenticated) cannot succeed there. This flow runs on the Chromium projects only.
    test.skip(
      testInfo.project.name.startsWith('web-mobile-webkit'),
      'WebKit drops Secure cookies over http',
    );
    const username = `e2e.${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    await register(page, username);
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByTestId('task-list-home')).toBeVisible();
    await expect(page.getByTestId('welcome')).toHaveCount(0);

    const origin = new URL(page.url()).origin;
    const out = await page.request.post('/api/v1/auth/logout', {
      data: {},
      headers: { Origin: origin },
    });
    expect(out.ok()).toBe(true);

    await login(page, username);
    await expect(page.getByTestId('task-list-home')).toBeVisible();
    await expect(page.getByTestId('welcome')).toHaveCount(0);

    const other = await browser.newContext({ locale: 'es-MX', baseURL: origin });
    try {
      const page2 = await other.newPage();
      await login(page2, username);
      await expect(page2.getByTestId('task-list-home')).toBeVisible();
      await expect(page2.getByTestId('welcome')).toHaveCount(0);
    } finally {
      await other.close();
    }
  });
});
