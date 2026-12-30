import { expect, test, type Page } from '@playwright/test';
import { registerNewUser } from './helpers';

async function addTask(page: Page, title: string) {
  const field = page.getByLabel('Agregar una tarea');
  await field.fill(title);
  await field.press('Enter');
  await expect(page.getByRole('button', { name: `Editar «${title}»` })).toBeVisible();
}

async function createTag(page: Page, name: string, color: string) {
  const section = page.getByRole('region', { name: 'Etiquetas' });
  await section.getByLabel('Nombre de la etiqueta').fill(name);
  await section.getByRole('radio', { name: `Color ${color}` }).check();
  await section.getByRole('button', { name: 'Crear etiqueta' }).click();
  await expect(section.getByRole('checkbox', { name: `Etiqueta «${name}»` })).toBeChecked();
}

const chip = (page: Page, name: string) =>
  page.getByRole('list', { name: 'Etiquetas de la tarea' }).getByText(name, { exact: true });

test.describe('tags', () => {
  test.use({ locale: 'es-MX' });

  test.beforeEach(async ({ page }) => {
    await registerNewUser(page);
    await expect(page.getByRole('heading', { level: 2, name: 'Tareas' })).toBeVisible();
  });

  test('AC-40.1.1 a created tag is available in another list', async ({ page }) => {
    await addTask(page, 'Mudanza');
    await page.getByRole('button', { name: 'Editar «Mudanza»' }).click();
    await createTag(page, 'Casa', 'azul');
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();

    await page.getByRole('button', { name: 'Nueva lista' }).click();
    await page.getByLabel('Nombre de la nueva lista').fill('Compras');
    await page.getByLabel('Nombre de la nueva lista').press('Enter');
    await page.getByRole('link', { name: 'Compras', exact: true }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Compras' })).toBeVisible();
    await addTask(page, 'Leche');
    await page.getByRole('button', { name: 'Editar «Leche»' }).click();

    const checkbox = page
      .getByRole('region', { name: 'Etiquetas' })
      .getByRole('checkbox', { name: 'Etiqueta «Casa»' });
    await expect(checkbox).toBeVisible();
    await expect(checkbox).not.toBeChecked();
  });

  test('AC-40.1.2 two assigned tags show on the row with their color', async ({ page }) => {
    await addTask(page, 'Mudanza');
    await page.getByRole('button', { name: 'Editar «Mudanza»' }).click();
    await createTag(page, 'Casa', 'azul');
    await createTag(page, 'Urgente', 'rojo');

    const check = async () => {
      await expect(chip(page, 'Casa')).toHaveCSS('background-color', 'rgb(30, 136, 229)');
      await expect(chip(page, 'Urgente')).toHaveCSS('background-color', 'rgb(229, 57, 53)');
    };
    await check();
    await page.reload();
    await check();
  });
});
