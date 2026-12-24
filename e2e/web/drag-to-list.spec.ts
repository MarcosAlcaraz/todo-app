import { expect, test, type Page } from '@playwright/test';
import { registerNewUser } from './helpers';

async function addTask(page: Page, title: string) {
  const field = page.getByLabel('Agregar una tarea');
  await field.fill(title);
  await field.press('Enter');
  await expect(page.getByRole('button', { name: `Editar «${title}»` })).toBeVisible();
}

test.describe('drag a task to another list of the sidebar (change drag-to-list)', () => {
  test.use({ locale: 'es-MX' });

  test('dragging «Pan» onto «Compras» moves it there', async ({ page }) => {
    test.skip(test.info().project.name !== 'web-desktop', 'mouse drag runs on the desktop project');
    await registerNewUser(page);
    await page.getByRole('button', { name: 'Nueva lista' }).click();
    await page.getByLabel('Nombre de la nueva lista').fill('Compras');
    await page.getByLabel('Nombre de la nueva lista').press('Enter');
    await expect(page.getByRole('link', { name: 'Compras', exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Tareas', exact: true }).click();
    await addTask(page, 'Pan');

    const from = (await page.getByRole('button', { name: 'Reordenar «Pan»' }).boundingBox())!;
    const to = (await page.getByRole('link', { name: 'Compras', exact: true }).boundingBox())!;
    const moved = page.waitForResponse(
      (r) => r.request().method() === 'PATCH' && /\/tasks\/[^/]+$/.test(r.url()) && r.ok(),
    );
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    // Past the 8 px activation distance, then onto the list in the sidebar.
    await page.mouse.move(from.x + from.width / 2 - 20, from.y + from.height / 2, { steps: 5 });
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 15 });
    await page.mouse.up();
    await moved;

    await expect(page.getByRole('button', { name: 'Editar «Pan»' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Compras', exact: true }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Compras' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Editar «Pan»' })).toBeVisible();
  });
});
