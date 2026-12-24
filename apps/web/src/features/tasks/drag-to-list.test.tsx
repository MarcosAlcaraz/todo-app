import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import i18n from '../../i18n';
import { installFakeApi, makeList, makeTask } from '../../test/fakeApi';

function renderList() {
  return render(
    <MemoryRouter initialEntries={['/lists/l1']}>
      <App />
    </MemoryRouter>,
  );
}

const settle = () => act(() => new Promise((r) => setTimeout(r, 60)));

describe('drag a task onto another list of the sidebar (change drag-to-list)', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
    // jsdom has no layout: sidebar lists are stacked on the left (x 0–200), task rows on the
    // right (x 400–700), 40 px tall each, by their DOM index.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const item = this.closest('nav li, li.task');
      if (!item) return DOMRect.fromRect({ x: 0, y: 0, width: 0, height: 0 });
      const index = [...(item.parentElement?.children ?? [])].indexOf(item);
      const left = item.matches('li.task') ? 400 : 0;
      return DOMRect.fromRect({ x: left, y: index * 40, width: 200, height: 40 });
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function drag(title: string, to: { x: number; y: number }) {
    const row = (await screen.findByRole('button', { name: `Editar «${title}»` })).closest('li')!;
    fireEvent.mouseDown(row, { button: 0, clientX: 450, clientY: 20 });
    fireEvent.mouseMove(document, { clientX: 440, clientY: 20 });
    await settle();
    fireEvent.mouseMove(document, { clientX: to.x, clientY: to.y });
    await settle();
    fireEvent.mouseUp(document, { clientX: to.x, clientY: to.y });
  }

  it('dropping a task on «Casa» moves it there and leaves the open list', async () => {
    const { fetchMock } = installFakeApi({
      lists: [makeList('l1', 'Tareas', 'a0'), makeList('l2', 'Casa', 'a1')],
      tasks: [makeTask('t1', 'Pan', 'a0'), makeTask('t2', 'Leche', 'a1')],
    });
    renderList();
    // «Casa» is the second list of the sidebar: y 40–80.
    await drag('Pan', { x: 100, y: 60 });
    const pending = screen.getByRole('list', { name: 'Tareas pendientes' });
    await waitFor(() =>
      expect(within(pending).queryByRole('button', { name: 'Editar «Pan»' })).toBeNull(),
    );
    const call = fetchMock.mock.calls.find(
      ([url, init]) => String(url).endsWith('/tasks/t1') && init?.method === 'PATCH',
    );
    expect(JSON.parse(call![1]!.body as string)).toEqual({ listId: 'l2' });
    expect(within(pending).getByRole('button', { name: 'Editar «Leche»' })).toBeInTheDocument();
  });

  it('dropping a task on its own list changes nothing', async () => {
    const { fetchMock } = installFakeApi({
      lists: [makeList('l1', 'Tareas', 'a0'), makeList('l2', 'Casa', 'a1')],
      tasks: [makeTask('t1', 'Pan', 'a0')],
    });
    renderList();
    await drag('Pan', { x: 100, y: 20 });
    await settle();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
    expect(screen.getByRole('button', { name: 'Editar «Pan»' })).toBeInTheDocument();
  });
});
