import { expect, test, type Page } from '@playwright/test';
import { registerNewUser } from './helpers';

async function addTask(page: Page, title: string) {
  const field = page.getByLabel('Agregar una tarea');
  await field.fill(title);
  await field.press('Enter');
  await expect(page.getByRole('button', { name: `Editar «${title}»` })).toBeVisible();
}

const edit = (page: Page, title: string) => page.getByRole('button', { name: `Editar «${title}»` });

test.describe('list search', () => {
  test.use({ locale: 'es-MX' });

  test.beforeEach(async ({ page }) => {
    await registerNewUser(page);
    await expect(page.getByRole('heading', { level: 2, name: 'Tareas' })).toBeVisible();
    await addTask(page, 'Café con leche');
    await addTask(page, 'Pan');
    await addTask(page, 'Leche de avena');
    await page.getByRole('checkbox', { name: 'Completar «Leche de avena»' }).click();
    await expect(page.getByRole('button', { name: /^Completadas \(1\)/ })).toBeVisible();
  });

  test('AC-30.4.1 searching «CAFE» shows only the matching pending task', async ({ page }) => {
    await page.getByRole('searchbox', { name: 'Buscar en la lista' }).fill('CAFE');
    await expect(edit(page, 'Café con leche')).toBeVisible();
    await expect(edit(page, 'Pan')).toHaveCount(0);
    await expect(edit(page, 'Leche de avena')).toHaveCount(0);
  });

  test('AC-30.4.2 «Incluir completadas» also shows the completed match, struck through', async ({
    page,
  }) => {
    const box = page.getByRole('searchbox', { name: 'Buscar en la lista' });
    await box.fill('leche');
    await expect(edit(page, 'Café con leche')).toBeVisible();
    await expect(edit(page, 'Leche de avena')).toHaveCount(0);

    await page.getByRole('checkbox', { name: 'Incluir completadas' }).check();
    const done = edit(page, 'Leche de avena');
    await expect(done).toBeVisible();
    await expect(done).toHaveCSS('text-decoration-line', 'line-through');
  });

  test('AC-30.4.3 a text only in a completed task without the box shows no results', async ({
    page,
  }) => {
    await page.getByRole('searchbox', { name: 'Buscar en la lista' }).fill('avena');
    await expect(page.getByText('Sin resultados.')).toBeVisible();
    await expect(edit(page, 'Leche de avena')).toHaveCount(0);
  });

  test('AC-30.4.4 clearing the text shows the list again', async ({ page }) => {
    const box = page.getByRole('searchbox', { name: 'Buscar en la lista' });
    await box.fill('cafe');
    await expect(edit(page, 'Pan')).toHaveCount(0);

    await box.fill('');
    await expect(edit(page, 'Pan')).toBeVisible();
    await expect(edit(page, 'Café con leche')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Resultados de búsqueda' })).toHaveCount(0);
  });
});
