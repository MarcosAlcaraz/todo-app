import { expect, test, type Page } from '@playwright/test';

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

test.describe('browser in English', () => {
  test.use({ locale: 'en-US' });

  test('AC-10.2.1 shows the UI in English with no console errors (AC-10.1.3)', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'My tasks' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    expect(errors).toEqual([]);
  });
});

test.describe('browser in another language', () => {
  test.use({ locale: 'fr-FR' });

  test('AC-10.2.2 falls back to Spanish', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Mis tareas' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  });

  test('AC-10.2.3 switches to English without reload and keeps it after reload', async ({
    page,
  }) => {
    await page.goto('/');
    await page.evaluate(() => {
      (window as unknown as { __marker: boolean }).__marker = true;
    });
    await page.getByLabel('Idioma').selectOption('en');
    await expect(page.getByRole('heading', { level: 1, name: 'My tasks' })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __marker?: boolean }).__marker)).toBe(
      true,
    );
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'My tasks' })).toBeVisible();
  });
});
