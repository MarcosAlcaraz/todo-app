import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import i18n from '../../i18n';
import { installFakeApi, makeTask } from '../../test/fakeApi';

function renderList() {
  return render(
    <MemoryRouter initialEntries={['/lists/l1']}>
      <App />
    </MemoryRouter>,
  );
}

const titlesIn = (list: HTMLElement) =>
  within(list)
    .getAllByRole('checkbox')
    .map((c) => c.getAttribute('aria-label'));

describe('tasks', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('Enter adds the task at the end of the pending ones and clears the field', async () => {
    installFakeApi({ tasks: [makeTask('t0', 'Primera', 'a000')] });
    renderList();
    await screen.findByRole('checkbox', { name: 'Completar «Primera»' });

    const field = screen.getByLabelText('Agregar una tarea');
    await userEvent.type(field, 'Segunda{Enter}');
    await screen.findByRole('checkbox', { name: 'Completar «Segunda»' });
    expect(field).toHaveValue('');
    expect(titlesIn(screen.getByRole('list', { name: 'Tareas pendientes' }))).toEqual([
      'Completar «Primera»',
      'Completar «Segunda»',
    ]);
  });

  it('a task added while the initial load is in flight appears only once', async () => {
    const { fetchMock } = installFakeApi();
    const original = fetchMock.getMockImplementation()!;
    let releaseLoad!: () => void;
    let releasePost!: () => void;
    const loadHeld = new Promise<void>((resolve) => (releaseLoad = resolve));
    const postHeld = new Promise<void>((resolve) => (releasePost = resolve));
    // Server order: POST commits, then the GET reads (and sees the task); client order: the GET
    // answer arrives before the POST answer.
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (!url.endsWith('/lists/l1/tasks')) return original(url, init);
      if ((init?.method ?? 'GET') === 'GET') return loadHeld.then(() => original(url, init));
      const committed = original(url, init);
      releaseLoad();
      return postHeld.then(() => committed);
    });
    renderList();

    await userEvent.type(await screen.findByLabelText('Agregar una tarea'), 'Uno{Enter}');
    await screen.findByRole('checkbox', { name: 'Completar «Uno»' });
    releasePost();
    await waitFor(() => expect(screen.getByLabelText('Agregar una tarea')).toHaveValue(''));
    expect(screen.getAllByRole('checkbox', { name: 'Completar «Uno»' })).toHaveLength(1);
  });

  it('completing moves the task to Completadas, struck through, and unchecking restores its place', async () => {
    installFakeApi({
      tasks: [
        makeTask('t1', 'Uno', 'a001'),
        makeTask('t2', 'Dos', 'a002'),
        makeTask('t3', 'Tres', 'a003'),
      ],
    });
    renderList();
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Completar «Uno»' }));

    const group = await screen.findByRole('button', { name: 'Completadas (1)' });
    expect(group).toBeInTheDocument();
    const done = screen.getByRole('list', { name: 'Tareas completadas' });
    expect(within(done).getByRole('button', { name: 'Editar «Uno»' })).toHaveStyle({
      textDecoration: 'line-through',
    });
    expect(titlesIn(screen.getByRole('list', { name: 'Tareas pendientes' }))).toEqual([
      'Completar «Dos»',
      'Completar «Tres»',
    ]);

    await userEvent.click(within(done).getByRole('checkbox', { name: 'Completar «Uno»' }));
    await screen.findByRole('list', { name: 'Tareas pendientes' });
    expect(screen.queryByRole('button', { name: /Completadas/ })).not.toBeInTheDocument();
    expect(titlesIn(screen.getByRole('list', { name: 'Tareas pendientes' }))).toEqual([
      'Completar «Uno»',
      'Completar «Dos»',
      'Completar «Tres»',
    ]);
  });

  it('the Completadas header toggles the group and shows the count', async () => {
    installFakeApi({
      tasks: [makeTask('t1', 'Uno', 'a001', true), makeTask('t2', 'Dos', 'a002', true)],
    });
    renderList();
    const header = await screen.findByRole('button', { name: 'Completadas (2)' });
    expect(header).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('list', { name: 'Tareas completadas' })).toBeInTheDocument();

    await userEvent.click(header);
    expect(header).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('list', { name: 'Tareas completadas' })).not.toBeInTheDocument();
    expect(header).toHaveTextContent('Completadas (2)');

    await userEvent.click(header);
    expect(screen.getByRole('list', { name: 'Tareas completadas' })).toBeInTheDocument();
  });

  it('edits title and notes and deletes a task', async () => {
    const { fetchMock, tasks } = installFakeApi({ tasks: [makeTask('t1', 'Uno', 'a001')] });
    renderList();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar «Uno»' }));
    const form = screen.getByRole('form', { name: 'Detalle de la tarea' });
    const title = screen.getByRole('textbox', { name: 'Título' });
    await userEvent.clear(title);
    await userEvent.type(title, 'Uno bis');
    await userEvent.type(within(form).getByLabelText('Notas'), 'con notas');
    await userEvent.click(within(form).getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByRole('button', { name: 'Editar «Uno bis»' })).toBeInTheDocument();
    expect(tasks[0]).toMatchObject({ title: 'Uno bis', notes: 'con notas' });

    await userEvent.click(screen.getByRole('button', { name: 'Editar «Uno bis»' }));
    await userEvent.click(screen.getByRole('button', { name: 'Borrar tarea' }));
    expect(screen.queryByRole('button', { name: /Editar/ })).not.toBeInTheDocument();
    // The delete waits for the undo notice; closing it sends it.
    expect(fetchMock.mock.calls.some(([, i]) => i?.method === 'DELETE')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }));
    await vi.waitFor(() =>
      expect(fetchMock.mock.calls.some(([, i]) => i?.method === 'DELETE')).toBe(true),
    );
  });
});
