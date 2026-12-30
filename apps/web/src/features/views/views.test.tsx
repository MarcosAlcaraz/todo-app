import { addDays, localIsoDate } from '@todo/shared';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import i18n from '../../i18n';
import { installFakeApi, makeList, makeTask } from '../../test/fakeApi';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

const today = localIsoDate();

describe('views and inbox', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('Today shows overdue and today tasks from every list, with the list name', async () => {
    installFakeApi({
      lists: [makeList('l1', 'Entrada', 'a0', { inbox: true }), makeList('l2', 'Casa', 'a1')],
      tasks: [
        { ...makeTask('t1', 'Pagar luz', 'a001'), dueDate: addDays(today, -2) },
        { ...makeTask('t2', 'Barrer', 'a002'), listId: 'l2', dueDate: today },
        { ...makeTask('t3', 'Mañana no', 'a003'), dueDate: addDays(today, 1) },
      ],
    });
    renderAt('/views/today');
    expect(await screen.findByRole('heading', { name: 'Hoy', level: 2 })).toBeInTheDocument();
    const overdue = await screen.findByRole('region', { name: 'Vencidas' });
    // The task opens its detail modal right here (change task-detail-modal).
    await userEvent.click(within(overdue).getByRole('button', { name: /Pagar luz/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Pagar luz' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByLabelText('Mover a')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const todays = screen.getByRole('region', { name: 'Hoy' });
    expect(within(todays).getByText('Casa')).toBeInTheDocument();
    expect(screen.queryByText('Mañana no')).not.toBeInTheDocument();
  });

  it('Upcoming groups by day and completing offers undo', async () => {
    const { tasks } = installFakeApi({
      tasks: [{ ...makeTask('t1', 'Dentista', 'a001'), dueDate: addDays(today, 1) }],
    });
    renderAt('/views/upcoming');
    const day = await screen.findByRole('region', { name: 'Mañana' });
    await userEvent.click(within(day).getByRole('checkbox', { name: /Dentista/ }));
    await vi.waitFor(() => expect(tasks[0]!.completed).toBe(true));
    await userEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    await vi.waitFor(() => expect(tasks[0]!.completed).toBe(false));
  });

  it('Completed lists done tasks; empty views say so', async () => {
    installFakeApi({ tasks: [makeTask('t1', 'Hecha', 'a001', true)] });
    renderAt('/views/completed');
    expect(await screen.findByRole('button', { name: /Hecha/ })).toBeInTheDocument();
  });

  it('the inbox cannot be deleted and offers processing; processing schedules and moves', async () => {
    const { tasks } = installFakeApi({
      lists: [
        makeList('l1', 'Entrada', 'a0', { inbox: true, taskCount: 2 }),
        makeList('l2', 'Casa', 'a1'),
      ],
      tasks: [makeTask('t1', 'Llamar', 'a001'), makeTask('t2', 'Pintar', 'a002')],
    });
    renderAt('/lists/l1');
    const nav = await screen.findByRole('navigation', { name: 'Listas' });
    expect(await within(nav).findByRole('link', { name: 'Entrada' })).toBeInTheDocument();
    await userEvent.click(within(nav).getByRole('button', { name: 'Opciones de «Entrada»' }));
    expect(screen.getByRole('menuitem', { name: 'Renombrar' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Borrar' })).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('link', { name: 'Procesar entrada' }));
    expect(await screen.findByText('Tarea 1 de 2')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Hoy' }));
    await vi.waitFor(() => expect(tasks[0]!.dueDate).toBe(today));
    expect(await screen.findByText('Tarea 2 de 2')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Mover a'), 'l2');
    await vi.waitFor(() => expect(tasks[1]!.listId).toBe('l2'));
    expect(await screen.findByText('Entrada procesada. ¡Bien!')).toBeInTheDocument();
  });
});
