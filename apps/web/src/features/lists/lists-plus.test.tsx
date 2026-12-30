import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import i18n from '../../i18n';
import { installFakeApi, makeList, makeTag, makeTask } from '../../test/fakeApi';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe('lists-plus', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('shows progress, nests sub-lists and keeps archived lists apart', async () => {
    installFakeApi({
      lists: [
        makeList('l1', 'Trabajo', 'a0', { taskCount: 4, doneCount: 1 }),
        makeList('l2', 'Proyecto', 'a1', { parentId: 'l1' }),
        makeList('l3', 'Viejo', 'a2', { archived: true }),
      ],
    });
    renderAt('/lists/l1');
    const nav = await screen.findByRole('navigation', { name: 'Listas' });
    expect(await within(nav).findByLabelText('1 de 4 completadas')).toHaveTextContent('1/4');
    const sub = within(nav).getByRole('list', { name: 'Sublistas de Trabajo' });
    expect(within(sub).getByRole('link', { name: 'Proyecto' })).toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'Viejo' })).not.toBeInTheDocument();
    expect(within(nav).getByText('Archivadas (1)')).toBeInTheDocument();
  });

  it('archives the open list and restores it', async () => {
    const { lists } = installFakeApi({
      lists: [makeList('l1', 'Casa', 'a0'), makeList('l2', 'Otra', 'a1')],
    });
    renderAt('/lists/l1');
    await userEvent.click(await screen.findByRole('button', { name: 'Opciones de la lista' }));
    await userEvent.click(screen.getByRole('button', { name: 'Archivar lista' }));
    await vi.waitFor(() => expect(lists[0]!.archived).toBe(true));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const nav = screen.getByRole('navigation', { name: 'Listas' });
    await userEvent.click(await within(nav).findByText('Archivadas (1)'));
    await userEvent.click(within(nav).getByRole('button', { name: 'Restaurar: Casa' }));
    await vi.waitFor(() => expect(lists[0]!.archived).toBe(false));
    expect(await within(nav).findByRole('link', { name: 'Casa' })).toBeInTheDocument();
  });

  it('sets color, parent and reusable, and resets a reusable list', async () => {
    const done = { ...makeTask('t1', 'Cepillo', 'a001', true) };
    const { lists, tasks } = installFakeApi({
      lists: [makeList('l1', 'Maleta', 'a0'), makeList('l2', 'Viajes', 'a1')],
      tasks: [done],
    });
    renderAt('/lists/l1');
    await userEvent.click(await screen.findByRole('button', { name: 'Opciones de la lista' }));
    await userEvent.click(screen.getByRole('radio', { name: /verde/ }));
    await vi.waitFor(() => expect(lists[0]!.color).toBe('#43a047'));
    await userEvent.selectOptions(screen.getByLabelText('Dentro de'), 'l2');
    await vi.waitFor(() => expect(lists[0]!.parentId).toBe('l2'));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Lista reutilizable' }));
    await vi.waitFor(() => expect(lists[0]!.reusable).toBe(true));
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole('button', { name: 'Reiniciar' }));
    await vi.waitFor(() => expect(tasks[0]!.completed).toBe(false));
    expect(await screen.findByRole('checkbox', { name: /Cepillo/ })).not.toBeChecked();
  });

  it('manages tags: reorder, rename and merge', async () => {
    const { tags, tasks } = installFakeApi({
      tags: [
        makeTag('g1', 'casa', '#e53935', { taskCount: 1 }),
        makeTag('g2', 'hogar', '#43a047', { taskCount: 1 }),
      ],
      tasks: [
        {
          ...makeTask('t1', 'Barrer', 'a001'),
          tags: [{ id: 'g2', name: 'hogar', color: '#43a047' }],
        },
      ],
    });
    renderAt('/tags');
    await userEvent.click(await screen.findByRole('button', { name: 'Bajar «casa»' }));
    await vi.waitFor(() => expect(tags.map((g) => g.id)).toEqual(['g2', 'g1']));
    await userEvent.click(screen.getByRole('button', { name: 'Renombrar: casa' }));
    const input = screen.getByLabelText('Nombre de la etiqueta');
    await userEvent.clear(input);
    await userEvent.type(input, 'Casa{Enter}');
    await vi.waitFor(() => expect(tags.find((g) => g.id === 'g1')!.name).toBe('Casa'));
    await userEvent.selectOptions(screen.getByLabelText('Fusionar «hogar» en'), 'g1');
    await userEvent.click(screen.getByRole('button', { name: 'Fusionar' }));
    await vi.waitFor(() => expect(tags.map((g) => g.id)).toEqual(['g1']));
    expect(tasks[0]!.tags.map((g) => g.id)).toEqual(['g1']);
    expect(await screen.findByText('1 tarea')).toBeInTheDocument();
  });
});
