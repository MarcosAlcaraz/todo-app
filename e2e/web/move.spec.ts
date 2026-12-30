import { expect, test, type Page } from '@playwright/test';
import { registerNewUser } from './helpers';

async function addTask(page: Page, title: string) {
  const field = page.getByLabel('Agregar una tarea');
  await field.fill(title);
  await field.press('Enter');
  await expect(page.getByRole('button', { name: `Editar «${title}»` })).toBeVisible();
}

test.describe('move task to another list', () => {
  test.use({ locale: 'es-MX' });

  test.beforeEach(async () => {});

  test('AC-30.5.1 the task keeps everything and lands at the end of the destination', async ({
    page,
  }) => {
    await registerNewUser(page);
    await expect(page.getByRole('heading', { level: 2, name: 'Tareas' })).toBeVisible();

    // Destination list with one earlier task.
    await page.getByRole('button', { name: 'Nueva lista' }).click();
    await page.getByLabel('Nombre de la nueva lista').fill('Compras');
    await page.getByLabel('Nombre de la nueva lista').press('Enter');
    await page.getByRole('link', { name: 'Compras', exact: true }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Compras' })).toBeVisible();
    await addTask(page, 'Previa');

    // Source task with subtask, tag, star and reminder.
    await page.getByRole('link', { name: 'Tareas', exact: true }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Tareas' })).toBeVisible();
    await addTask(page, 'Mudanza');
    await page.getByRole('button', { name: 'Marcar como importante «Mudanza»' }).click();
    await page.getByRole('button', { name: 'Editar «Mudanza»' }).click();

    const subtask = page.getByLabel('Agregar una subtarea');
    await subtask.fill('Cajas');
    await subtask.press('Enter');
    await expect(
      page.getByRole('dialog').getByRole('checkbox', { name: 'Completar subtarea «Cajas»' }),
    ).toBeVisible();

    const tags = page.getByRole('region', { name: 'Etiquetas' });
    await tags.getByLabel('Nombre de la etiqueta').fill('Casa');
    await tags.getByRole('button', { name: 'Crear etiqueta' }).click();
    await expect(tags.getByRole('checkbox', { name: 'Etiqueta «Casa»' })).toBeChecked();

    const reminder = page.getByRole('form', { name: 'Recordatorio' });
    await reminder.getByLabel('Fecha y hora del recordatorio').fill('2099-01-01T09:30');
    await reminder.getByRole('button', { name: 'Guardar recordatorio' }).click();
    await expect(page.getByLabel(/^Recordatorio:/)).toBeVisible();

    await page.getByLabel('Mover a').selectOption({ label: 'Compras' });
    await expect(page.getByRole('button', { name: 'Editar «Mudanza»' })).toHaveCount(0);

    await page.getByRole('link', { name: 'Compras', exact: true }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Compras' })).toBeVisible();

    const check = async () => {
      const titles = page.getByRole('list', { name: 'Tareas pendientes' }).getByRole('button', {
        name: /^Editar/,
      });
      await expect(titles).toHaveText(['Previa', 'Mudanza']);
      await expect(
        page.getByRole('button', { name: 'Quitar importancia de «Mudanza»' }),
      ).toHaveAttribute('aria-pressed', 'true');
      await expect(
        page.getByRole('list', { name: 'Etiquetas de la tarea' }).getByText('Casa'),
      ).toBeVisible();
      await expect(page.getByLabel('Subtareas completadas: 0 de 1')).toBeVisible();
      await expect(page.getByLabel(/^Recordatorio:/)).toBeVisible();
    };
    await check();
    await page.reload();
    await check();
  });
});
