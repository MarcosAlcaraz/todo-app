import { expect, test, type Page } from '@playwright/test';
import { registerNewUser } from './helpers';

async function addTask(page: Page, title: string) {
  const field = page.getByLabel('Agregar una tarea');
  await field.fill(title);
  await field.press('Enter');
  await expect(page.getByRole('button', { name: `Editar «${title}»` })).toBeVisible();
}

async function addSubtask(page: Page, title: string) {
  const field = page.getByLabel('Agregar una subtarea');
  await field.fill(title);
  await field.press('Enter');
  await expect(page.getByRole('checkbox', { name: `Completar subtarea «${title}»` })).toBeVisible();
}

const subtaskLabels = (page: Page) =>
  page
    .getByRole('list', { name: 'Subtareas' })
    .getByRole('checkbox')
    .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));

test.describe('subtasks', () => {
  test.use({ locale: 'es-MX' });

  test.beforeEach(async ({ page }) => {
    await registerNewUser(page);
    await expect(page.getByRole('heading', { level: 2, name: 'Tareas' })).toBeVisible();
    await addTask(page, 'Mudanza');
    await page.getByRole('button', { name: 'Editar «Mudanza»' }).click();
  });

  test('AC-30.3.1 two subtasks appear in order and the task shows 0/2', async ({ page }) => {
    await addSubtask(page, 'Cajas');
    await addSubtask(page, 'Camión');
    expect(await subtaskLabels(page)).toEqual([
      'Completar subtarea «Cajas»',
      'Completar subtarea «Camión»',
    ]);
    const counter = page.getByLabel('Subtareas completadas: 0 de 2');
    await expect(counter).toHaveText('0/2');

    await page.reload();
    await expect(page.getByLabel('Subtareas completadas: 0 de 2')).toHaveText('0/2');
    await page.getByRole('button', { name: 'Editar «Mudanza»' }).click();
    await expect(page.getByRole('checkbox', { name: 'Completar subtarea «Cajas»' })).toBeVisible();
    expect(await subtaskLabels(page)).toEqual([
      'Completar subtarea «Cajas»',
      'Completar subtarea «Camión»',
    ]);
  });

  test('AC-30.3.2 completing a subtask strikes it through and the task shows 1/2', async ({
    page,
  }) => {
    await addSubtask(page, 'Cajas');
    await addSubtask(page, 'Camión');
    await page.getByRole('checkbox', { name: 'Completar subtarea «Cajas»' }).click();
    await expect(page.getByLabel('Subtareas completadas: 1 de 2')).toHaveText('1/2');
    await expect(
      page.getByRole('list', { name: 'Subtareas' }).getByText('Cajas', { exact: true }),
    ).toHaveCSS('text-decoration-line', 'line-through');
  });
});
