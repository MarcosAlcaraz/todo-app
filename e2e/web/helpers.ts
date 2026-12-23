import { expect, type Page } from '@playwright/test';

/** Registers a fresh user through the UI, waits for the protected home and returns the username. */
export async function registerNewUser(page: Page): Promise<string> {
  const username = `e2e.${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  await page.goto('/register');
  await page.getByLabel('Usuario').fill(username);
  await page.getByLabel('Contraseña').fill('correct horse battery staple');
  // Turnstile test keys (D-007) always pass; wait for the token before submitting.
  await expect(
    page.locator('[data-testid="turnstile"] input[name="cf-turnstile-response"]'),
  ).not.toHaveValue('', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Registrarme' }).click();
  // mvp-welcome: a first-time user sees the one-time welcome (AC-60.1.1) before the task list.
  const welcome = page.getByTestId('welcome');
  await expect(welcome).toBeVisible();
  await welcome.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByTestId('task-list-home')).toBeVisible();
  return username;
}
