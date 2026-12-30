import type { ListMemberDto } from '@todo/shared';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import i18n from '../../i18n';
import { installFakeApi, makeList, makeTask, testUser } from '../../test/fakeApi';

const owner: ListMemberDto = {
  userId: testUser.id,
  username: testUser.username,
  email: 'ana@example.com',
  role: 'owner',
  status: 'accepted',
};
const beto: ListMemberDto = {
  userId: 'u2',
  username: 'beto',
  email: 'beto@example.com',
  role: 'member',
  status: 'accepted',
};
const carla: ListMemberDto = {
  ...beto,
  userId: 'u3',
  username: 'carla',
  email: 'carla@ejemplo.mx',
};

function renderAt(path = '/lists/l1') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

const openTask = async (title: string) => {
  await userEvent.click(await screen.findByRole('button', { name: `Editar «${title}»` }));
  return screen.getByRole('dialog', { name: title });
};

describe('shared lists (change shared-lists)', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('hides «Asignar» on a list nobody else is in (C6.1)', async () => {
    installFakeApi({ tasks: [makeTask('t1', 'Pan', 'a0')] });
    renderAt();
    const dialog = await openTask('Pan');
    expect(within(dialog).queryByRole('heading', { name: 'Asignar' })).not.toBeInTheDocument();
  });

  it('filters the list people by email and shows the initials once assigned (C6.1, C6.2)', async () => {
    installFakeApi({
      lists: [makeList('l1', 'Casa', 'a0', { memberCount: 2 })],
      tasks: [makeTask('t1', 'Pan', 'a0')],
      members: { l1: [owner, beto, carla] },
    });
    renderAt();
    const dialog = await openTask('Pan');
    expect(within(dialog).getByRole('heading', { name: 'Asignar' })).toBeInTheDocument();
    const search = within(dialog).getByRole('combobox', { name: /Buscar persona/ });
    await userEvent.type(search, 'ejemplo.mx');
    const options = within(within(dialog).getByRole('listbox')).getAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual([expect.stringContaining('carla')]);
    await userEvent.keyboard('{Enter}');
    expect(await within(dialog).findByText('Asignada a carla')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(await screen.findByLabelText('Asignada a carla')).toHaveTextContent('CA');
  });

  it('the owner invites by email and sees the pending invitation; unknown people get a clear error', async () => {
    installFakeApi({
      lists: [makeList('l1', 'Casa', 'a0')],
      members: { l1: [owner] },
      people: [{ ...beto, role: 'member', status: 'pending' }],
    });
    renderAt();
    await userEvent.click(await screen.findByRole('button', { name: 'Compartir' }));
    const field = screen.getByLabelText('Invitar por correo o usuario');
    await userEvent.type(field, 'nadie@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Invitar' }));
    expect(
      await within(screen.getByRole('region', { name: 'Personas de la lista' })).findByRole(
        'alert',
      ),
    ).toHaveTextContent('No hay nadie con ese correo o usuario en este servidor.');
    await userEvent.clear(field);
    await userEvent.type(field, 'BETO@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Invitar' }));
    const panel = screen.getByRole('region', { name: 'Personas de la lista' });
    expect(await within(panel).findByRole('status')).toHaveTextContent(
      'Invitación enviada a beto.',
    );
    const people = within(panel).getByRole('list', { name: 'Personas' });
    expect(within(people).getByText('Invitación pendiente')).toBeInTheDocument();
  });

  it('filters a shared list by assignment, and a new task clears the filter (filtro-asignacion)', async () => {
    const of = (id: string, title: string, position: string, who: ListMemberDto | null) => ({
      ...makeTask(id, title, position),
      assignee: who && { id: who.userId, username: who.username },
    });
    installFakeApi({
      lists: [makeList('l1', 'Casa', 'a0', { memberCount: 2 })],
      tasks: [
        of('t1', 'Pan', 'a0', owner),
        of('t2', 'Luz', 'a1', beto),
        of('t3', 'Gas', 'a2', null),
        { ...of('t4', 'Agua', 'a3', beto), completed: true },
      ],
    });
    renderAt();
    const select = await screen.findByRole('combobox', { name: 'Asignación' });
    await screen.findByRole('button', { name: 'Editar «Pan»' });
    const titles = () =>
      screen.queryAllByRole('button', { name: /^Editar «/ }).map((x) => x.textContent);
    expect(
      within(select)
        .getAllByRole('option')
        .map((x) => x.textContent),
    ).toEqual(['Todas', 'Asignadas a mí', 'Sin asignar', 'beto']);
    await userEvent.selectOptions(select, 'Asignadas a mí');
    expect(titles()).toEqual(['Pan']);
    await userEvent.selectOptions(select, 'beto');
    expect(titles()).toEqual(['Luz', 'Agua']);
    await userEvent.selectOptions(select, 'Asignadas a mí');
    await userEvent.type(screen.getByLabelText('Agregar una tarea'), 'Leche{Enter}');
    expect(await screen.findByRole('button', { name: 'Editar «Leche»' })).toBeInTheDocument();
    expect(select).toHaveValue('all');
  });

  it('a list nobody else is in has no assignment filter', async () => {
    installFakeApi({ tasks: [makeTask('t1', 'Pan', 'a0')] });
    renderAt();
    await screen.findByRole('button', { name: 'Editar «Pan»' });
    expect(screen.queryByRole('combobox', { name: 'Asignación' })).not.toBeInTheDocument();
  });

  it('shows my invitations and accepting adds the list to the sidebar (C3.1, C3.2)', async () => {
    installFakeApi({
      invitations: [
        { listId: 'l9', listName: 'Viaje', invitedBy: 'beto', createdAt: '2026-12-01T00:00:00Z' },
      ],
    });
    renderAt();
    const box = await screen.findByRole('region', { name: 'Invitaciones' });
    expect(within(box).getByText('beto te invita a «Viaje».')).toBeInTheDocument();
    await userEvent.click(within(box).getByRole('button', { name: 'Aceptar' }));
    const sidebar = screen.getByRole('navigation', { name: 'Listas' });
    expect(await within(sidebar).findByRole('link', { name: /Viaje/ })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Invitaciones' })).not.toBeInTheDocument();
  });

  it('a member cannot rename or delete a shared list and can leave it', async () => {
    installFakeApi({
      lists: [
        makeList('l1', 'Tareas', 'a0', { inbox: true }),
        makeList('l2', 'Casa', 'a1', { role: 'member', memberCount: 1, ownerName: 'beto' }),
      ],
      members: {
        l2: [
          { ...owner, userId: 'u2', username: 'beto', role: 'owner' },
          { ...beto, userId: testUser.id, username: testUser.username },
        ],
      },
    });
    renderAt('/lists/l2');
    const sidebar = await screen.findByRole('navigation', { name: 'Listas' });
    await within(sidebar).findByRole('link', { name: /Casa/ });
    await userEvent.click(within(sidebar).getByRole('button', { name: 'Opciones de «Casa»' }));
    expect(screen.queryByRole('menuitem', { name: 'Renombrar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Borrar' })).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: '2 personas' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Salir de la lista' }));
    // Escape closes the question and leaves the modal under it open.
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    const people = screen.getByRole('dialog', { name: 'Personas de la lista: Casa' });
    await userEvent.click(within(people).getByRole('button', { name: 'Salir de la lista' }));
    const confirm = screen.getByRole('alertdialog', { name: '¿Salir de la lista?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Salir de la lista' }));
    await vi.waitFor(() =>
      expect(within(sidebar).queryByRole('link', { name: /Casa/ })).not.toBeInTheDocument(),
    );
  });

  it('refuses an email another account uses (C1.1)', async () => {
    installFakeApi();
    renderAt('/settings');
    const field = await screen.findByLabelText('Correo');
    await vi.waitFor(() => expect(field).toBeEnabled());
    await userEvent.type(field, 'taken@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Otra cuenta ya usa ese correo.');
  });
});
