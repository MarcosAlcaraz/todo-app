import type { SubtaskDto } from '@todo/shared';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import i18n from '../../i18n';
import { installFakeApi, makeTask } from '../../test/fakeApi';

const sub = (id: string, taskId: string, title: string): SubtaskDto => ({
  id,
  taskId,
  title,
  completed: false,
  position: `a${id}`,
  createdAt: '2026-01-01T00:00:00Z',
});
/** Also after a drop that opens a dialog: dnd-kit swallows clicks for 50 ms. */
const settle = () => act(() => new Promise((r) => setTimeout(r, 60)));

describe('subtasks in the list and the two-level drag (header-subtareas-cuenta)', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('es');
    // jsdom has no layout: rows are 40 px tall, stacked by their DOM index.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const row = this.closest('li.task');
      if (!row) return DOMRect.fromRect({ x: -900, y: -900, width: 0, height: 0 });
      const index = [...(row.parentElement?.children ?? [])].indexOf(row);
      return DOMRect.fromRect({ x: 400, y: index * 40, width: 300, height: 40 });
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const setup = (extra = {}) => {
    const fake = installFakeApi({
      tasks: [
        makeTask('A', 'Pan', 'a001'),
        { ...makeTask('B', 'Leche', 'a002'), ...extra },
        makeTask('C', 'Sal', 'a003'),
      ],
      subtasks: [sub('1', 'A', 'Integral')],
    });
    render(
      <MemoryRouter initialEntries={['/lists/l1']}>
        <App />
      </MemoryRouter>,
    );
    return fake;
  };
  const rows = () =>
    [...screen.getByRole('list', { name: 'Tareas pendientes' }).querySelectorAll('li.task')].map(
      (li) =>
        `${li.classList.contains('subtask') ? '- ' : ''}${li.querySelector('.task-title')!.textContent}`,
    );
  const bar = () => document.querySelector('.drop-line')?.className ?? '';

  /** Drags the row `from` (index) to the row `to`, `dx` px sideways; `drop` false leaves it held. */
  async function drag(title: RegExp, from: number, to: number, dx: number) {
    const row = (await screen.findByRole('button', { name: title })).closest('li')!;
    const y = from * 40 + 20;
    fireEvent.mouseDown(row, { button: 0, clientX: 450, clientY: y });
    fireEvent.mouseMove(document, { clientX: 460, clientY: y });
    await settle();
    fireEvent.mouseMove(document, { clientX: 450 + dx, clientY: to * 40 + 20 });
    await settle();
    return () => fireEvent.mouseUp(document, { clientX: 450 + dx, clientY: to * 40 + 20 });
  }

  it('shows the subtasks under their task, completes them there, and can hide them', async () => {
    const { subtasks } = setup();
    await waitFor(() => expect(rows()).toEqual(['Pan', '- Integral', 'Leche', 'Sal']));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Completar subtarea «Integral»' }));
    await waitFor(() => expect(subtasks[0]!.completed).toBe(true));
    expect(await screen.findByLabelText('Subtareas completadas: 1 de 1')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Mostrar subtareas' }));
    expect(rows()).toEqual(['Pan', 'Leche', 'Sal']);
    expect(localStorage.getItem('todo.showSubtasks')).toBe('0');
  });

  it('dragged to the right: short bar, and it becomes a subtask of the task above', async () => {
    const { fetchMock } = setup();
    await screen.findByText('Integral');
    const drop = await drag(/^Editar «Leche»/, 2, 2, 50);
    expect(bar()).toContain('drop-line-subtask');
    expect(document.querySelector('.drop-line')).toHaveTextContent('Integral');
    drop();
    await waitFor(() => expect(rows()).toEqual(['Pan', '- Integral', '- Leche', 'Sal']));
    const call = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/tasks/B/nest'));
    expect(JSON.parse(call![1]!.body as string)).toEqual({ parentId: 'A', beforeId: null });
    expect(bar()).toBe('');
  });

  it('dragged straight: long bar, and it only moves', async () => {
    const { fetchMock } = setup();
    await screen.findByText('Integral');
    const drop = await drag(/^Editar «Sal»/, 3, 2, 0);
    expect(bar()).toContain('drop-line-task');
    drop();
    await waitFor(() => expect(rows()).toEqual(['Pan', '- Integral', 'Sal', 'Leche']));
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/nest'))).toBe(false);
  });

  it('a subtask dragged to the left becomes a task', async () => {
    setup();
    const drop = await drag(/^Subtarea «Integral»/, 1, 1, -50);
    expect(bar()).toContain('drop-line-task');
    drop();
    await waitFor(() => expect(rows()).toEqual(['Pan', 'Integral', 'Leche', 'Sal']));
  });

  it('asks first when the task has data a subtask cannot keep', async () => {
    const { fetchMock } = setup({ notes: 'Desnatada' });
    await screen.findByText('Integral');
    const nested = () => fetchMock.mock.calls.some(([url]) => String(url).endsWith('/nest'));
    (await drag(/^Editar «Leche»/, 2, 2, 50))();
    await settle();
    const dialog = await screen.findByRole('alertdialog', { name: '¿Convertir en subtarea?' });
    expect(nested()).toBe(false);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(rows()).toEqual(['Pan', '- Integral', 'Leche', 'Sal']);
    (await drag(/^Editar «Leche»/, 2, 2, 50))();
    await settle();
    await userEvent.click(await screen.findByRole('button', { name: 'Convertir' }));
    await waitFor(() => expect(rows()).toEqual(['Pan', '- Integral', '- Leche', 'Sal']));
  });

  it('the keyboard reaches both levels', async () => {
    setup();
    await screen.findByText('Integral');
    screen.getByRole('button', { name: 'Reordenar «Leche»' }).focus();
    await userEvent.keyboard(' ');
    await settle();
    await userEvent.keyboard('{ArrowRight}');
    await settle();
    await userEvent.keyboard(' ');
    await waitFor(() => expect(rows()).toEqual(['Pan', '- Integral', '- Leche', 'Sal']));
  });
});
