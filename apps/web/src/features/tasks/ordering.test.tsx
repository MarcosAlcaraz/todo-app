import { act, render, screen, waitFor, within } from '@testing-library/react';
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

const titles = () =>
  within(screen.getByRole('list', { name: 'Tareas pendientes' }))
    .getAllByRole('button', { name: /^Editar/ })
    .map((b) => b.textContent);

describe('ordering', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
    // jsdom has no layout: give every row a box stacked by its DOM index so the keyboard
    // sensor can find the neighbour above/below.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const row = this.closest('li.task');
      const index = row ? [...(row.parentElement?.children ?? [])].indexOf(row) : 0;
      return DOMRect.fromRect({ x: 0, y: index * 40, width: 300, height: 40 });
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const seed = () => [
    makeTask('a', 'A', 'a001'),
    makeTask('b', 'B', 'a002'),
    makeTask('c', 'C', 'a003'),
  ];

  async function moveCUp() {
    const handle = await screen.findByRole('button', { name: 'Reordenar «C»' });
    handle.focus();
    // dnd-kit measures droppables on a timer after the drag starts and after each move.
    const settle = () => act(() => new Promise((r) => setTimeout(r, 60)));
    await userEvent.keyboard(' ');
    await settle();
    await userEvent.keyboard('{ArrowUp}');
    await settle();
    await userEvent.keyboard('{ArrowUp}');
    await settle();
    await userEvent.keyboard(' ');
  }

  it('moving C before A with the keyboard gives C, A, B and calls move with the id of A', async () => {
    const { fetchMock } = installFakeApi({ tasks: seed() });
    renderList();
    await moveCUp();
    await waitFor(() => expect(titles()).toEqual(['C', 'A', 'B']));
    const call = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/tasks/c/move'));
    expect(call).toBeDefined();
    expect(JSON.parse(call![1]!.body as string)).toEqual({ beforeId: 'a' });
  });

  it('a failed move restores the order and shows the notice', async () => {
    const { fetchMock } = installFakeApi({ tasks: seed() });
    const original = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((url: string, init?: RequestInit) =>
      String(url).endsWith('/move')
        ? Promise.resolve(new Response(JSON.stringify({ error: 'boom' }), { status: 500 }))
        : original(url, init),
    );
    renderList();
    await moveCUp();
    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos completar la acción');
    expect(titles()).toEqual(['A', 'B', 'C']);
  });

  it('completed tasks have no drag handle', async () => {
    installFakeApi({ tasks: [makeTask('a', 'A', 'a001'), makeTask('z', 'Z', 'a002', true)] });
    renderList();
    expect(await screen.findByRole('button', { name: 'Reordenar «A»' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reordenar «Z»' })).not.toBeInTheDocument();
  });
});
