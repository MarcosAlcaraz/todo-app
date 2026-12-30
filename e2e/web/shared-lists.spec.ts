import { expect, test, type Page } from '@playwright/test';
import { registerNewUser } from './helpers';

async function addTask(page: Page, title: string) {
  const field = page.getByLabel('Agregar una tarea');
  await field.fill(title);
  await field.press('Enter');
  await expect(page.getByRole('button', { name: `Editar «${title}»` })).toBeVisible();
}

test.describe('shared lists (change shared-lists)', () => {
  test.use({ locale: 'es-MX' });

  test('C6.1 + C6.2 «Asignar» appears once someone accepts, searches people and marks the row', async ({
    browser,
  }) => {
    // Two people, two browsers and two sign-ups: about 25 s on a free machine.
    test.slow();
    const ownerContext = await browser.newContext({ locale: 'es-MX' });
    const guestContext = await browser.newContext({ locale: 'es-MX' });
    const owner = await ownerContext.newPage();
    const guest = await guestContext.newPage();
    const guestName = await registerNewUser(guest);
    await registerNewUser(owner);

    // The owner sets up a list with a task: alone in it, the task has no «Asignar» (C6.1).
    await owner.getByRole('button', { name: 'Nueva lista' }).click();
    await owner.getByLabel('Nombre de la nueva lista').fill('Casa');
    await owner.getByLabel('Nombre de la nueva lista').press('Enter');
    await owner.getByRole('link', { name: 'Casa', exact: true }).click();
    await addTask(owner, 'Pagar la luz');
    await owner.getByRole('button', { name: 'Editar «Pagar la luz»' }).click();
    const detail = owner.getByRole('dialog', { name: 'Pagar la luz' });
    await expect(detail.getByRole('heading', { name: 'Asignar' })).toHaveCount(0);
    await owner.keyboard.press('Escape');

    // Invite by username; the guest accepts from the sidebar.
    await owner.getByRole('button', { name: 'Compartir' }).click();
    await owner.getByLabel('Invitar por correo o usuario').fill(guestName);
    await owner.getByRole('button', { name: 'Invitar', exact: true }).click();
    await expect(owner.getByText(`Invitación enviada a ${guestName}.`)).toBeVisible();

    await guest.reload();
    const invitations = guest.getByRole('region', { name: 'Invitaciones' });
    await invitations.getByRole('button', { name: 'Aceptar' }).click();
    await guest.getByRole('link', { name: /Casa/ }).click();
    await expect(guest.getByRole('button', { name: 'Editar «Pagar la luz»' })).toBeVisible();

    // Now the owner can search the list's people inside the task and assign (C6.2).
    await owner.reload();
    await owner.getByRole('button', { name: 'Editar «Pagar la luz»' }).click();
    const reopened = owner.getByRole('dialog', { name: 'Pagar la luz' });
    await expect(reopened.getByRole('heading', { name: 'Asignar' })).toBeVisible();
    await reopened.getByRole('combobox', { name: /Buscar persona/ }).fill(guestName.slice(0, 8));
    await reopened.getByRole('option', { name: new RegExp(guestName.replace('.', '\\.')) }).click();
    await expect(reopened.getByText(`Asignada a ${guestName}`)).toBeVisible();
    await owner.keyboard.press('Escape');
    await expect(owner.getByLabel(`Asignada a ${guestName}`)).toBeVisible();

    // The guest sees it in «Asignadas a mí».
    await guest.getByRole('link', { name: 'Asignadas a mí' }).click();
    await expect(guest.getByRole('button', { name: 'Editar «Pagar la luz»' })).toBeVisible();

    await ownerContext.close();
    await guestContext.close();
  });
});
