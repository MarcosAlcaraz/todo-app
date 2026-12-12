import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TaskDto } from '@todo/shared';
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

const work = { id: 'g1', name: 'Trabajo', color: '#2563eb' };
const home = { id: 'g2', name: 'Casa', color: '#16a34a' };
const withTags = (task: TaskDto, tags: TaskDto['tags'], starred = false): TaskDto => ({
  ...task,
  tags,
  starred,
});

const groupItems = (name: string) =>
  within(screen.getByRole('list', { name })).getAllByRole('button', { name: /^Editar/ });

describe('grouping', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('by tag: one group per tag, two-tag task in both, untagged in «Sin etiqueta»', async () => {
    installFakeApi({
      tasks: [
        withTags(makeTask('a', 'Uno', 'a001'), [work]),
        withTags(makeTask('b', 'Dos', 'a002'), [work, home]),
        makeTask('c', 'Tres', 'a003'),
      ],
    });
    renderList();
    await screen.findByRole('button', { name: 'Editar «Uno»' });
    await userEvent.selectOptions(screen.getByLabelText('Agrupar por'), 'Etiqueta');

    const headings = await screen.findAllByRole('heading', { level: 3 });
    expect(headings.map((h) => h.textContent)).toEqual(['Casa', 'Trabajo', 'Sin etiqueta']);
    expect(groupItems('Casa').map((b) => b.textContent)).toEqual(['Dos']);
    expect(groupItems('Trabajo').map((b) => b.textContent)).toEqual(['Uno', 'Dos']);
    expect(groupItems('Sin etiqueta').map((b) => b.textContent)).toEqual(['Tres']);
    expect(screen.queryByRole('button', { name: /^Reordenar/ })).not.toBeInTheDocument();
  });

  it('by star: «Importantes» comes before «Otras»', async () => {
    installFakeApi({
      tasks: [makeTask('a', 'Uno', 'a001'), withTags(makeTask('b', 'Dos', 'a002'), [], true)],
    });
    renderList();
    await screen.findByRole('button', { name: 'Editar «Uno»' });
    await userEvent.selectOptions(screen.getByLabelText('Agrupar por'), 'Estrella');
    const headings = await screen.findAllByRole('heading', { level: 3 });
    expect(headings.map((h) => h.textContent)).toEqual(['Importantes', 'Otras']);
  });

  it('with order C, A, B, grouping by tag and back to free order shows C, A, B without moving', async () => {
    const { fetchMock } = installFakeApi({
      tasks: [makeTask('a', 'A', 'a002'), makeTask('b', 'B', 'a003'), makeTask('c', 'C', 'a001')],
    });
    renderList();
    const order = () =>
      within(screen.getByRole('list', { name: 'Tareas pendientes' }))
        .getAllByRole('button', { name: /^Editar/ })
        .map((b) => b.textContent);
    await waitFor(() => expect(screen.getAllByRole('button', { name: /^Editar/ })).toHaveLength(3));
    expect(order()).toEqual(['C', 'A', 'B']);

    const select = screen.getByLabelText('Agrupar por');
    await userEvent.selectOptions(select, 'Etiqueta');
    await screen.findByRole('heading', { level: 3, name: 'Sin etiqueta' });
    await userEvent.selectOptions(screen.getByLabelText('Agrupar por'), 'Orden libre');
    await waitFor(() => expect(order()).toEqual(['C', 'A', 'B']));
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/move'))).toBe(false);
  });

  it('a list with viewMode star opens already grouped by star', async () => {
    installFakeApi({
      lists: [
        {
          id: 'l1',
          name: 'Tareas',
          viewMode: 'star',
          position: 'a0',
          createdAt: '2026-01-01T00:00:00Z',
          ...LIST_DEFAULTS,
        },
      ],
      tasks: [withTags(makeTask('a', 'Uno', 'a001'), [], true)],
    });
    renderList();
    expect(await screen.findByRole('heading', { level: 3, name: 'Importantes' })).toBeVisible();
    expect(screen.getByLabelText('Agrupar por')).toHaveValue('star');
  });
});
