import { render, screen, waitFor } from '@testing-library/react';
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

const list = (id: string, name: string, position: string): ListDto => ({
  id,
  name,
  viewMode: 'free',
  position,
  createdAt: '2026-01-01T00:00:00Z',
  ...LIST_DEFAULTS,
});
const twoLists = [list('l1', 'Tareas', 'a0'), list('l2', 'Compras', 'a1')];

describe('move to another list', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('choosing «Mover a» → «Compras» sends listId and removes the task from the panel', async () => {
    const { fetchMock, tasks } = installFakeApi({
      lists: twoLists,
      tasks: [makeTask('t1', 'Leche', 'a001')],
    });
    renderList();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar «Leche»' }));
    await userEvent.selectOptions(screen.getByLabelText('Mover a'), 'Compras');

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Editar «Leche»' })).toBeNull(),
    );
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH')!;
    expect(JSON.parse(patch[1]!.body as string)).toEqual({ listId: 'l2' });
    expect(tasks[0]!.listId).toBe('l2');
  });

  it('a failure shows the notice and keeps the task', async () => {
    const { fetchMock } = installFakeApi({
      lists: twoLists,
      tasks: [makeTask('t1', 'Leche', 'a001')],
    });
    const original = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((url: string, init?: RequestInit) =>
      init?.method === 'PATCH'
        ? Promise.resolve(new Response(JSON.stringify({ error: 'boom' }), { status: 500 }))
        : original(url, init),
    );
    renderList();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar «Leche»' }));
    await userEvent.selectOptions(screen.getByLabelText('Mover a'), 'Compras');

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos completar la acción');
    expect(screen.getByRole('button', { name: 'Editar «Leche»' })).toBeVisible();
  });

  it('with a single list there is no «Mover a» selector', async () => {
    installFakeApi({ tasks: [makeTask('t1', 'Leche', 'a001')] });
    renderList();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar «Leche»' }));
    expect(screen.queryByLabelText('Mover a')).toBeNull();
  });
});
