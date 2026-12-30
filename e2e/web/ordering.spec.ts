import { expect, test, type Page } from '@playwright/test';
import { registerNewUser } from './helpers';

async function addTask(page: Page, title: string) {
  const field = page.getByLabel('Agregar una tarea');
  await field.fill(title);
  await field.press('Enter');
  await expect(page.getByRole('button', { name: `Editar «${title}»` })).toBeVisible();
}

async function expectOrder(page: Page, order: string[]) {
  await expect(
    page.getByRole('list', { name: 'Tareas pendientes' }).getByRole('button', { name: /^Editar/ }),
  ).toHaveText(order);
}

test.describe('ordering', () => {
  test.use({ locale: 'es-MX' });

  test.beforeEach(async ({ page }) => {
    await registerNewUser(page);
    await expect(page.getByRole('heading', { level: 2, name: 'Tareas' })).toBeVisible();
    for (const title of ['A', 'B', 'C']) await addTask(page, title);
    await expectOrder(page, ['A', 'B', 'C']);
  });

  test('AC-40.3.1 dragging C before A gives C, A, B and survives a reload', async ({ page }) => {
    test.skip(test.info().project.name !== 'web-desktop', 'mouse drag runs on the desktop project');
    const from = (await page.getByRole('button', { name: 'Reordenar «C»' }).boundingBox())!;
    const to = (await page.getByRole('button', { name: 'Reordenar «A»' }).boundingBox())!;
    const move = page.waitForResponse((r) => r.url().endsWith('/move') && r.ok());
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    // Past the 8 px activation distance, then onto A's row.
    await page.mouse.move(from.x + from.width / 2, from.y - 20, { steps: 5 });
    await page.mouse.move(to.x + to.width / 2, to.y - 4, { steps: 10 });
    await page.mouse.up();
    await move;

    await expectOrder(page, ['C', 'A', 'B']);
    await page.reload();
    await expectOrder(page, ['C', 'A', 'B']);
  });

  test('AC-40.3.3 a long press and drag with touch reorders like on desktop', async ({ page }) => {
    test.skip(
      test.info().project.name !== 'web-mobile-chromium',
      'touch drag runs on the mobile Chromium project',
    );
    // The sidebar comes first on a phone: bring the rows into the screen before touching them.
    await page.getByRole('button', { name: 'Reordenar «C»' }).scrollIntoViewIfNeeded();
    const from = (await page.getByRole('button', { name: 'Reordenar «C»' }).boundingBox())!;
    const to = (await page.getByRole('button', { name: 'Reordenar «A»' }).boundingBox())!;
    const x = from.x + from.width / 2;
    const y = from.y + from.height / 2;
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: string, points: { x: number; y: number }[]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });

    const move = page.waitForResponse((r) => r.url().endsWith('/move') && r.ok());
    await touch('touchStart', [{ x, y }]);
    await page.waitForTimeout(400); // longer than the 250 ms press delay
    const targetY = to.y + to.height / 2 - 4;
    for (let i = 1; i <= 10; i++) {
      await touch('touchMove', [{ x, y: y + ((targetY - y) * i) / 10 }]);
      await page.waitForTimeout(20);
    }
    await touch('touchEnd', []);
    await move;

    await expectOrder(page, ['C', 'A', 'B']);
    await page.reload();
    await expectOrder(page, ['C', 'A', 'B']);
  });
});
