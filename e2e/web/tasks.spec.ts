import { expect, test, type Page } from '@playwright/test';
import { registerNewUser } from './helpers';

async function addTask(page: Page, title: string) {
  const field = page.getByLabel('Agregar una tarea');
  await field.fill(title);
  await field.press('Enter');
  await expect(page.getByRole('button', { name: `Editar «${title}»` })).toBeVisible();
}

const pendingLabels = (page: Page) =>
  page
    .getByRole('list', { name: 'Tareas pendientes' })
    .getByRole('checkbox')
    .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));

test.describe('tasks', () => {
  test.use({ locale: 'es-MX' });

  test.beforeEach(async ({ page }) => {
    await registerNewUser(page);
    await expect(page.getByRole('heading', { level: 2, name: 'Tareas' })).toBeVisible();
  });

  test('AC-30.2.1 Enter adds the task at the end of the pending ones', async ({ page }) => {
    await addTask(page, 'Uno');
    await addTask(page, 'Dos');
    expect(await pendingLabels(page)).toEqual(['Completar «Uno»', 'Completar «Dos»']);
    await expect(page.getByLabel('Agregar una tarea')).toHaveValue('');
  });

  test('AC-30.2.2 title and notes persist after reload', async ({ page }) => {
    await addTask(page, 'Comprar leche');
    await page.getByRole('button', { name: 'Editar «Comprar leche»' }).click();
    const form = page.getByRole('form', { name: 'Detalle de la tarea' });
    await page.getByRole('dialog').getByLabel('Título').fill('Comprar leche entera');
    await form.getByLabel('Notas').fill('Dos litros');
    await form.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('button', { name: 'Editar «Comprar leche entera»' })).toBeVisible();

    await page.reload();
    await page.getByRole('button', { name: 'Editar «Comprar leche entera»' }).click();
    await expect(page.getByLabel('Notas')).toHaveValue('Dos litros');
  });

  test('AC-30.2.3 completing moves the task to Completadas, struck through', async ({ page }) => {
    await addTask(page, 'Uno');
    await addTask(page, 'Dos');
    await page.getByRole('checkbox', { name: 'Completar «Uno»' }).click();
    await expect(page.getByRole('button', { name: 'Completadas (1)' })).toBeVisible();
    const done = page.getByRole('list', { name: 'Tareas completadas' });
    await expect(done.getByRole('button', { name: 'Editar «Uno»' })).toHaveCSS(
      'text-decoration-line',
      'line-through',
    );
    expect(await pendingLabels(page)).toEqual(['Completar «Dos»']);
  });

  test('AC-30.2.4 the Completadas header folds and unfolds and shows the count', async ({
    page,
  }) => {
    await addTask(page, 'Uno');
    await addTask(page, 'Dos');
    await page.getByRole('checkbox', { name: 'Completar «Uno»' }).click();
    await page.getByRole('checkbox', { name: 'Completar «Dos»' }).click();
    const header = page.getByRole('button', { name: 'Completadas (2)' });
    await expect(header).toHaveAttribute('aria-expanded', 'true');
    await header.click();
    await expect(header).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('list', { name: 'Tareas completadas' })).toHaveCount(0);
    await expect(header).toHaveText('Completadas (2)');
    await header.click();
    await expect(page.getByRole('list', { name: 'Tareas completadas' })).toBeVisible();
  });

  test('AC-30.2.5 unchecking returns the task to its previous position', async ({ page }) => {
    await addTask(page, 'Uno');
    await addTask(page, 'Dos');
    await addTask(page, 'Tres');
    await page.getByRole('checkbox', { name: 'Completar «Uno»' }).click();
    await expect(page.getByRole('button', { name: 'Completadas (1)' })).toBeVisible();
    await page
      .getByRole('list', { name: 'Tareas completadas' })
      .getByRole('checkbox', { name: 'Completar «Uno»' })
      .click();
    await expect(page.getByRole('button', { name: /Completadas/ })).toHaveCount(0);
    expect(await pendingLabels(page)).toEqual([
      'Completar «Uno»',
      'Completar «Dos»',
      'Completar «Tres»',
    ]);
  });
});
