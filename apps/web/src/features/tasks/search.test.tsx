import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ListDto } from '@todo/shared';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import i18n from '../../i18n';
import { installFakeApi, makeTask } from '../../test/fakeApi';
import { LIST_DEFAULTS } from '../../test/fakeApi';

function renderList() {
  return render(
    <MemoryRouter initialEntries={['/lists/l1']}>
      <App />
    </MemoryRouter>,
  );
}

const seed = () => [
  makeTask('a', 'Café con leche', 'a001'),
  makeTask('b', 'Pan', 'a002'),
  makeTask('c', 'Leche de avena', 'a003', true),
];

describe('list search', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('matches without accents or case and leaves out completed tasks by default', async () => {
    installFakeApi({ tasks: seed() });
    renderList();
    await screen.findByRole('button', { name: 'Editar «Pan»' });
    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar en la lista' }), 'CAFE');

    expect(await screen.findByRole('button', { name: 'Editar «Café con leche»' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Editar «Pan»' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Resultados de búsqueda' })).toBeVisible();
    expect(screen.queryByRole('button', { name: /Reordenar/ })).toBeNull();
  });

  it('«Incluir completadas» shows the matching completed task struck through', async () => {
    installFakeApi({ tasks: seed() });
    renderList();
    await screen.findByRole('button', { name: 'Editar «Pan»' });
    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar en la lista' }), 'avena');
    expect(await screen.findByText('Sin resultados.')).toBeVisible();

    await userEvent.click(screen.getByRole('checkbox', { name: 'Incluir completadas' }));
    const done = await screen.findByRole('button', { name: 'Editar «Leche de avena»' });
    expect(done).toHaveStyle({ textDecoration: 'line-through' });
    expect(screen.queryByText('Sin resultados.')).toBeNull();
  });

  it('clearing the text restores the list grouped by star without changing the view mode', async () => {
    const tasks = seed();
    tasks[1]!.starred = true;
    const { fetchMock, lists } = installFakeApi({
      tasks,
      lists: [
        {
          id: 'l1',
          name: 'Tareas',
          viewMode: 'star',
          position: 'a0',
          createdAt: '2026-01-01T00:00:00Z',
          ...LIST_DEFAULTS,
        } satisfies ListDto,
      ],
    });
    renderList();
    await screen.findByRole('heading', { level: 3, name: 'Importantes' });
    const box = screen.getByRole('searchbox', { name: 'Buscar en la lista' });
    await userEvent.type(box, 'cafe');
    await screen.findByRole('heading', { name: 'Resultados de búsqueda' });
    expect(screen.queryByRole('heading', { level: 3, name: 'Importantes' })).toBeNull();

    await userEvent.clear(box);
    expect(await screen.findByRole('heading', { level: 3, name: 'Importantes' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Editar «Pan»' })).toBeVisible();
    expect(lists[0]!.viewMode).toBe('star');
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
  });
});
