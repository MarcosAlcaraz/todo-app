import { expect, test } from '@playwright/test';
import { registerNewUser } from './helpers';

test.describe('lists', () => {
  test.use({ locale: 'es-MX' });

  test.beforeEach(async ({ page }) => {
    await registerNewUser(page);
  });

  test('AC-30.1.1 a new user has the initial list Tareas', async ({ page }) => {
    await expect(page.getByRole('link', { name: 'Tareas', exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/lists\/[0-9a-f-]+$/);
  });

  test('AC-30.1.2 creates, renames and deletes a list together with its tasks', async ({
    page,
  }) => {
    await page.getByRole('button', { name: 'Nueva lista' }).click();
    await page.getByLabel('Nombre de la nueva lista').fill('Compras');
    await page.getByLabel('Nombre de la nueva lista').press('Enter');
    await expect(page.getByRole('link', { name: 'Compras', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Opciones de «Compras»' }).click();
    await page.getByRole('menuitem', { name: 'Renombrar' }).click();
    await page.getByLabel('Nuevo nombre de la lista').fill('Super');
    await page.getByLabel('Nuevo nombre de la lista').press('Enter');
    await expect(page.getByRole('link', { name: 'Super', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Compras', exact: true })).toHaveCount(0);

    await page.getByLabel('Agregar una tarea').fill('Leche');
    await page.getByLabel('Agregar una tarea').press('Enter');
    await expect(page.getByRole('button', { name: 'Editar «Leche»' })).toBeVisible();

    await page.getByRole('button', { name: 'Opciones de «Super»' }).click();
    await page.getByRole('menuitem', { name: 'Borrar' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Borrar lista' }).click();
    await expect(page.getByRole('link', { name: 'Super', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Editar «Leche»' })).toHaveCount(0);
  });
});
