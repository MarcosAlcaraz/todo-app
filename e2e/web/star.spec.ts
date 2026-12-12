import { expect, test, type Page } from '@playwright/test';
import { registerNewUser } from './helpers';

async function addTask(page: Page, title: string) {
  const field = page.getByLabel('Agregar una tarea');
  await field.fill(title);
  await field.press('Enter');
  await expect(page.getByRole('button', { name: `Editar «${title}»` })).toBeVisible();
}

test.describe('star', () => {
  test.use({ locale: 'es-MX' });

  test.beforeEach(async ({ page }) => {
    await registerNewUser(page);
    await expect(page.getByRole('heading', { level: 2, name: 'Tareas' })).toBeVisible();
    await addTask(page, 'Mudanza');
  });

  test('AC-40.2.1 clicking the star fills it and it persists after reload', async ({ page }) => {
    await page.getByRole('button', { name: 'Marcar como importante «Mudanza»' }).click();
    const star = page.getByRole('button', { name: 'Quitar importancia de «Mudanza»' });
    await expect(star).toHaveAttribute('aria-pressed', 'true');
    await expect(star).toHaveText('★');

    await page.reload();
    await expect(
      page.getByRole('button', { name: 'Quitar importancia de «Mudanza»' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  test('AC-40.2.2 a second click removes the star, also after reload', async ({ page }) => {
    await page.getByRole('button', { name: 'Marcar como importante «Mudanza»' }).click();
    await page.getByRole('button', { name: 'Quitar importancia de «Mudanza»' }).click();
    const star = page.getByRole('button', { name: 'Marcar como importante «Mudanza»' });
    await expect(star).toHaveAttribute('aria-pressed', 'false');

    await page.reload();
    await expect(
      page.getByRole('button', { name: 'Marcar como importante «Mudanza»' }),
    ).toHaveAttribute('aria-pressed', 'false');
  });
});
