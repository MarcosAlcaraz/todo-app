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
  await expect(
    page.getByRole('dialog').getByRole('checkbox', { name: `Completar subtarea «${title}»` }),
  ).toBeVisible();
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
    await expect(
      page.getByRole('dialog').getByRole('checkbox', { name: 'Completar subtarea «Cajas»' }),
    ).toBeVisible();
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
    await page
      .getByRole('dialog')
      .getByRole('checkbox', { name: 'Completar subtarea «Cajas»' })
      .click();
    await expect(page.getByLabel('Subtareas completadas: 1 de 2')).toHaveText('1/2');
    await expect(
      page.getByRole('list', { name: 'Subtareas' }).getByText('Cajas', { exact: true }),
    ).toHaveCSS('text-decoration-line', 'line-through');
  });
});

test.describe('two-level drag', () => {
  test.use({ locale: 'es-MX' });

  test('dragging right nests a task under the one above; left takes it out', async ({ page }) => {
    test.skip(test.info().project.name !== 'web-desktop', 'mouse drag runs on the desktop project');
    await registerNewUser(page);
    await addTask(page, 'Mudanza');
    await addTask(page, 'Cajas');
    const list = page.getByRole('list', { name: 'Tareas pendientes' });
    const drag = async (name: string, dx: number, bar: string) => {
      const box = (await page.getByRole('button', { name }).boundingBox())!;
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y, { steps: 8 });
      await expect(list.locator(bar)).toHaveCount(1);
      await page.mouse.up();
    };
    await drag('Reordenar «Cajas»', 60, '.drop-line-subtask');
    await expect(page.getByLabel('Subtareas completadas: 0 de 1')).toBeVisible();
    await expect(list.getByRole('button', { name: /^Editar/ })).toHaveText(['Mudanza']);
    await page.reload();
    await expect(list.getByRole('button', { name: /^Subtarea «Cajas»/ })).toBeVisible();
    await drag('Reordenar «Cajas»', -60, '.drop-line-task');
    await expect(list.getByRole('button', { name: /^Editar/ })).toHaveText(['Mudanza', 'Cajas']);
  });
});
