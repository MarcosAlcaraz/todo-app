import { expect, test } from '@playwright/test';

test.use({ locale: 'fr-FR' });

test('AC-10.1.3 admin home renders translated, switches language, no console errors', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  await expect(
    page.getByRole('heading', { level: 1, name: "Administración · It's Done" }),
  ).toBeVisible();
  await page.getByLabel('Idioma').selectOption('en');
  await expect(page.getByRole('heading', { level: 1, name: "Admin · It's Done" })).toBeVisible();
  expect(errors).toEqual([]);
});
