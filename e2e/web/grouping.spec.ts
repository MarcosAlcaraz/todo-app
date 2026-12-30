import { expect, test, type Browser, type Page } from '@playwright/test';
import { registerNewUser } from './helpers';

async function addTask(page: Page, title: string) {
  const field = page.getByLabel('Agregar una tarea');
  await field.fill(title);
  await field.press('Enter');
  await expect(page.getByRole('button', { name: `Editar «${title}»` })).toBeVisible();
}

/** Opens the task, assigns the tags (creating the missing ones) and closes the panel. */
async function tagTask(page: Page, title: string, tags: { name: string; color: string }[]) {
  // The tag list loads when the panel opens. Wait until it renders the tags the server returned,
  // so an existing tag is never created a second time.
  const tagsLoaded = page
    .waitForResponse(
      (r) => r.request().method() === 'GET' && /\/tags$/.test(new URL(r.url()).pathname),
    )
    .then((r) => r.json() as Promise<{ tags: unknown[] }>);
  await page.getByRole('button', { name: `Editar «${title}»` }).click();
  const { tags: known } = await tagsLoaded;
  const section = page.getByRole('region', { name: 'Etiquetas' });
  await expect(section.getByRole('checkbox', { name: /^Etiqueta «/ })).toHaveCount(known.length);
  for (const { name, color } of tags) {
    const existing = section.getByRole('checkbox', { name: `Etiqueta «${name}»` });
    if (await existing.count()) {
      // The checkbox is controlled: it flips only after the server confirms, so click and let
      // the assertion below wait instead of using check(), which verifies the state at once.
      if (!(await existing.isChecked())) await existing.click();
    } else {
      await section.getByLabel('Nombre de la etiqueta').fill(name);
      await section.getByRole('radio', { name: `Color ${color}` }).check();
      await section.getByRole('button', { name: 'Crear etiqueta' }).click();
    }
    await expect(section.getByRole('checkbox', { name: `Etiqueta «${name}»` })).toBeChecked();
  }
  await page.getByRole('button', { name: 'Cancelar' }).click();
}

const group = (page: Page, name: string) =>
  page.getByRole('list', { name, exact: true }).getByRole('button', { name: /^Editar/ });

const groupBy = (page: Page, mode: string) =>
  page.getByLabel('Agrupar por').selectOption({ label: mode });

test.describe('grouping', () => {
  test.use({ locale: 'es-MX' });

  test.beforeEach(async ({ page }) => {
    await registerNewUser(page);
    await expect(page.getByRole('heading', { level: 2, name: 'Tareas' })).toBeVisible();
  });

  test('AC-40.4.1 group by tag: one group per tag, two-tag task in both, rest in «Sin etiqueta»', async ({
    page,
  }) => {
    for (const title of ['Uno', 'Dos', 'Tres']) await addTask(page, title);
    await tagTask(page, 'Uno', [{ name: 'Casa', color: 'azul' }]);
    await tagTask(page, 'Dos', [
      { name: 'Casa', color: 'azul' },
      { name: 'Trabajo', color: 'rojo' },
    ]);

    await groupBy(page, 'Etiqueta');
    await expect(page.getByRole('heading', { level: 3 })).toHaveText([
      'Casa',
      'Trabajo',
      'Sin etiqueta',
    ]);
    await expect(group(page, 'Casa')).toHaveText(['Uno', 'Dos']);
    await expect(group(page, 'Trabajo')).toHaveText(['Dos']);
    await expect(group(page, 'Sin etiqueta')).toHaveText(['Tres']);
  });

  test('AC-40.4.2 group by star: «Importantes» before «Otras»', async ({ page }) => {
    for (const title of ['Uno', 'Dos']) await addTask(page, title);
    await page.getByRole('button', { name: 'Marcar como importante «Dos»' }).click();
    await expect(page.getByRole('button', { name: 'Quitar importancia de «Dos»' })).toBeVisible();

    await groupBy(page, 'Estrella');
    await expect(page.getByRole('heading', { level: 3 })).toHaveText(['Importantes', 'Otras']);
    await expect(group(page, 'Importantes')).toHaveText(['Dos']);
    await expect(group(page, 'Otras')).toHaveText(['Uno']);
  });

  test('AC-40.4.3 grouping and going back to free order keeps C, A, B', async ({ page }) => {
    for (const title of ['A', 'B', 'C']) await addTask(page, title);
    // Reorder through the API (the drag itself is covered by ordering.spec.ts).
    await page.evaluate(async () => {
      const get = async (url: string) => (await fetch(url)).json();
      const { lists } = await get('/api/v1/lists');
      const { tasks } = await get(`/api/v1/lists/${lists[0].id}/tasks`);
      const id = (title: string) => tasks.find((x: { title: string }) => x.title === title).id;
      await fetch(`/api/v1/tasks/${id('C')}/move`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ beforeId: id('A') }),
      });
    });
    await page.reload();
    const pending = page
      .getByRole('list', { name: 'Tareas pendientes' })
      .getByRole('button', { name: /^Editar/ });
    await expect(pending).toHaveText(['C', 'A', 'B']);

    await groupBy(page, 'Etiqueta');
    await expect(group(page, 'Sin etiqueta')).toHaveText(['C', 'A', 'B']);
    await groupBy(page, 'Orden libre');
    await expect(pending).toHaveText(['C', 'A', 'B']);
  });

  test('AC-40.4.4 the mode survives a reload and shows on another device', async ({
    page,
    browser,
  }) => {
    await addTask(page, 'Uno');
    const saved = page.waitForResponse((r) => r.request().method() === 'PATCH' && r.ok());
    await groupBy(page, 'Estrella');
    await saved;
    await expect(page.getByRole('heading', { level: 3, name: 'Otras' })).toBeVisible();

    await page.reload();
    await expect(page.getByLabel('Agrupar por')).toHaveValue('star');
    await expect(page.getByRole('heading', { level: 3, name: 'Otras' })).toBeVisible();

    // Second browser context = another device: same user, fresh session.
    const other = await signInElsewhere(browser, page);
    await expect(other.getByLabel('Agrupar por')).toHaveValue('star');
    await other.context().close();
  });
});

/** Opens a new context and signs in with the user registered in `page` (read from the API). */
async function signInElsewhere(browser: Browser, page: Page): Promise<Page> {
  const username = await page.evaluate(async () => {
    const res = await fetch('/api/v1/me');
    return ((await res.json()) as { user: { username: string } }).user.username;
  });
  const context = await browser.newContext({
    baseURL: page.url().split('/lists')[0],
    locale: 'es-MX',
  });
  const other = await context.newPage();
  await other.goto('/login');
  await other.getByLabel('Usuario').fill(username);
  await other.getByLabel('Contraseña').fill('correct horse battery staple');
  await other.getByRole('button', { name: /Iniciar sesión|Entrar/ }).click();
  await expect(other.getByTestId('task-list-home')).toBeVisible();
  return other;
}
