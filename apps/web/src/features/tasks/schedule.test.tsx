import { addDays, localIsoDate } from '@todo/shared';
import { fireEvent, render, screen, within } from '@testing-library/react';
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

describe('task scheduling', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sets date, time and priority from the detail and shows them in the row', async () => {
    const { tasks } = installFakeApi({ tasks: [makeTask('t1', 'Dentista', 'a001')] });
    renderList();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar «Dentista»' }));
    const today = localIsoDate();
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: today } });
    await vi.waitFor(() => expect(tasks[0]!.dueDate).toBe(today));
    fireEvent.change(await screen.findByLabelText('Hora'), { target: { value: '09:30' } });
    await vi.waitFor(() => expect(tasks[0]!.dueTime).toBe('09:30'));
    await userEvent.selectOptions(screen.getByLabelText('Prioridad'), '1');
    await vi.waitFor(() => expect(tasks[0]!.priority).toBe(1));
    const row = screen.getByRole('button', { name: 'Editar «Dentista»' }).closest('li')!;
    expect(within(row).getByText('📅 Hoy 09:30')).toBeInTheDocument();
    expect(within(row).getByText('P1')).toBeInTheDocument();
  });

  it('marks overdue dates and shows someday and future start', async () => {
    const yesterday = addDays(localIsoDate(), -1);
    const nextMonth = addDays(localIsoDate(), 30);
    installFakeApi({
      tasks: [
        { ...makeTask('t1', 'Tarde', 'a001'), dueDate: yesterday },
        { ...makeTask('t2', 'Luego', 'a002'), someday: true, startDate: nextMonth },
      ],
    });
    renderList();
    const late = (await screen.findByRole('button', { name: 'Editar «Tarde»' })).closest('li')!;
    expect(within(late).getByLabelText(/^Vencida: /)).toHaveClass('overdue');
    const later = screen.getByRole('button', { name: 'Editar «Luego»' }).closest('li')!;
    expect(within(later).getByText('Algún día')).toBeInTheDocument();
    expect(within(later).getByText(/^Desde /)).toBeInTheDocument();
  });

  it('groups a list by priority', async () => {
    installFakeApi({
      tasks: [
        { ...makeTask('t1', 'Baja', 'a001'), priority: 4 },
        { ...makeTask('t2', 'Urgente', 'a002'), priority: 1 },
        makeTask('t3', 'Nada', 'a003'),
      ],
    });
    renderList();
    await screen.findByRole('button', { name: 'Editar «Baja»' });
    await userEvent.selectOptions(screen.getByLabelText('Agrupar por'), 'priority');
    const headings = await screen.findAllByRole('heading', { level: 3 });
    expect(headings.map((h) => h.textContent)).toEqual([
      'P1 · urgente',
      'P4 · baja',
      'Sin prioridad',
    ]);
  });

  it('sets a weekly repeat on chosen days and shows it in the row', async () => {
    const { tasks } = installFakeApi({
      tasks: [{ ...makeTask('t1', 'Regar', 'a001'), dueDate: localIsoDate() }],
    });
    renderList();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar «Regar»' }));
    await userEvent.selectOptions(screen.getByLabelText('Repetir'), 'week');
    await vi.waitFor(() => expect(tasks[0]!.recurrence).toMatchObject({ unit: 'week' }));
    await userEvent.click(await screen.findByRole('checkbox', { name: 'lun' }));
    await vi.waitFor(() => expect(tasks[0]!.recurrence?.weekdays).toEqual([1]));
    const row = screen.getByRole('button', { name: 'Editar «Regar»' }).closest('li')!;
    expect(within(row).getByText('🔁 Cada semana (lun)')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Repetir'), '');
    await vi.waitFor(() => expect(tasks[0]!.recurrence).toBeNull());
  });

  it('repeat needs a date', async () => {
    installFakeApi({ tasks: [makeTask('t1', 'Sin fecha', 'a001')] });
    renderList();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar «Sin fecha»' }));
    expect(screen.getByLabelText('Repetir')).toBeDisabled();
  });
});
