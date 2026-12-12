import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

// Must match ADMIN_USERNAME / ADMIN_PASSWORD given to the API in playwright.config.ts.
const ADMIN = { username: 'e2e.admin', password: 'e2e-admin-passphrase-2026' };
const USER_PASSWORD = 'correct horse battery staple';
const WEB_ORIGIN = 'http://127.0.0.1:5183';

test.use({ locale: 'es-MX' });

const unique = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Creates a plain user through the API (Turnstile's always-pass dummy token, D-007). */
async function createUser(
  playwright: { request: { newContext: (o: { baseURL: string }) => Promise<APIRequestContext> } },
  username: string,
) {
  const ctx = await playwright.request.newContext({ baseURL: WEB_ORIGIN });
  const res = await ctx.post('/api/v1/auth/register', {
    data: { username, password: USER_PASSWORD, turnstileToken: 'XXXX.DUMMY.TOKEN.XXXX' },
    headers: { Origin: WEB_ORIGIN },
  });
  expect(res.status()).toBe(201);
  return ctx; // keeps the user's session cookie
}

async function signInAsAdmin(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Usuario').fill(ADMIN.username);
  await page.getByLabel('Contraseña').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Usuarios' })).toBeVisible();
}

test('AC-50.1.1 / AC-50.1.2 the admin sees the paginated list and searches it', async ({
  page,
  playwright,
}) => {
  const tag = `zq${unique()}`;
  await createUser(playwright, `${tag}.ana`);
  await createUser(playwright, `${tag}.beto`);
  await signInAsAdmin(page);

  const table = page.getByRole('table');
  for (const col of ['Usuario', 'Rol', 'Estado', 'Fecha de alta', 'Último acceso']) {
    await expect(table.getByRole('columnheader', { name: col })).toBeVisible();
  }
  await expect(page.getByRole('navigation', { name: 'Paginación de usuarios' })).toContainText(
    /Página 1 de \d+/,
  );

  await page.getByLabel('Buscar', { exact: true }).fill(`${tag}.AN`);
  await page.getByRole('button', { name: 'Buscar usuario' }).click();
  await expect(table.getByRole('rowheader', { name: `${tag}.ana` })).toBeVisible();
  await expect(table.getByRole('rowheader', { name: `${tag}.beto` })).toHaveCount(0);
});

test('AC-50.1.3 a plain user sees the access-denied screen', async ({ page, playwright }) => {
  const username = `zq${unique()}`;
  await createUser(playwright, username);
  await page.goto('/login');
  await page.getByLabel('Usuario').fill(username);
  await page.getByLabel('Contraseña').fill(USER_PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByTestId('access-denied')).toBeVisible();
  await expect(page.getByTestId('access-denied')).toContainText('Acceso denegado');
});

test('AC-50.2.1 reset shows the temporary password once, ends the sessions and forces a change', async ({
  page,
  playwright,
}) => {
  const username = `zq${unique()}`;
  const userCtx = await createUser(playwright, username);
  expect((await userCtx.get('/api/v1/me')).status()).toBe(200);

  await signInAsAdmin(page);
  await page.getByLabel('Buscar', { exact: true }).fill(username);
  await page.getByRole('button', { name: 'Buscar usuario' }).click();
  await page.getByRole('button', { name: `Restablecer la contraseña de ${username}` }).click();

  const dialog = page.getByRole('dialog');
  const temporary = (await dialog.getByTestId('temporary-password').textContent()) ?? '';
  expect(temporary).toHaveLength(16);
  await dialog.getByRole('button', { name: 'Cerrar' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText(temporary)).toHaveCount(0);

  // The user's previous session is gone.
  expect((await userCtx.get('/api/v1/me')).status()).toBe(401);

  // Signing in on the web app with the temporary password asks for a new one.
  await page.goto(`${WEB_ORIGIN}/login`);
  await page.getByLabel('Usuario').fill(username);
  await page.getByLabel('Contraseña').fill(temporary);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Cambiar contraseña' })).toBeVisible();
});
