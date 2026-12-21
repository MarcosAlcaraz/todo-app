import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import i18n from '../../i18n';
import { installFakeApi, makeList, makeTask } from '../../test/fakeApi';
import { PLAN_KEY, STATE_KEY } from './storage';

function renderPomodoro(path = '/focus') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

const loggedMinutes = (fetchMock: ReturnType<typeof installFakeApi>['fetchMock']) =>
  fetchMock.mock.calls
    .filter(([url, init]) => String(url).endsWith('/focus/sessions') && init?.method === 'POST')
    .map(
      ([, init]) => JSON.parse(String(init?.body)) as { minutes: number; taskId: string | null },
    );

const wait = (ms: number) =>
  act(async () => {
    vi.advanceTimersByTime(ms);
  });

describe('pomodoro (change pomodoro)', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('es');
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows the ring, the countdown and one filled Start button; the plan is remembered', async () => {
    installFakeApi();
    renderPomodoro();
    expect(await screen.findByRole('heading', { name: 'Pomodoro', level: 2 })).toBeInTheDocument();
    const ring = screen.getByRole('progressbar', { name: 'Tiempo restante de la fase' });
    expect(ring).toHaveAttribute('aria-valuenow', '100');
    expect(screen.getByRole('timer')).toHaveTextContent('25:00');
    expect(screen.getByText('Sesión 1 de 4')).toBeInTheDocument();
    const variants = ['tinted', 'gray', 'secondary', 'plain', 'outline', 'glass', 'destructive'];
    const filled = [...document.querySelectorAll('.ds-button')].filter(
      (b) => !variants.some((v) => b.classList.contains(`ds-button--${v}`)),
    );
    expect(filled).toHaveLength(1);
    expect(filled[0]).toHaveTextContent('Iniciar');

    // 25 min → 1 h 25 min, 4 → 5 sessions, 5 → 4 min break.
    await userEvent.click(screen.getByRole('button', { name: 'Aumentar Horas' }));
    await userEvent.click(screen.getByRole('button', { name: 'Aumentar Sesiones' }));
    await userEvent.click(screen.getByRole('button', { name: 'Disminuir Descanso (min)' }));
    expect(screen.getByRole('timer')).toHaveTextContent('1:25:00');
    expect(screen.getByText('Sesión 1 de 5')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(PLAN_KEY)!)).toEqual({
      focusMinutes: 85,
      sessions: 5,
      breakMinutes: 4,
    });
  });

  it('allows 1 minute to 8 hours: 8 h locks the minutes, 0 h 0 min cannot start', async () => {
    localStorage.setItem(
      PLAN_KEY,
      JSON.stringify({ focusMinutes: 1, sessions: 1, breakMinutes: 0 }),
    );
    installFakeApi();
    renderPomodoro();
    await userEvent.click(await screen.findByRole('button', { name: 'Disminuir Minutos' }));
    expect(screen.getByRole('button', { name: 'Iniciar' })).toBeDisabled();
    expect(screen.getByText('La sesión debe durar entre 1 minuto y 8 horas.')).toBeInTheDocument();
    for (let h = 0; h < 8; h++) {
      await userEvent.click(screen.getByRole('button', { name: 'Aumentar Horas' }));
    }
    expect(screen.getByRole('timer')).toHaveTextContent('8:00:00');
    expect(screen.getByRole('button', { name: 'Aumentar Horas' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Aumentar Minutos' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Iniciar' })).toBeEnabled();
  });

  it('start, pause, resume and restart; settings are locked while under way', async () => {
    installFakeApi();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderPomodoro();
    await userEvent.click(await screen.findByRole('button', { name: 'Iniciar' }));
    expect(screen.getByRole('button', { name: 'Pausar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aumentar Horas' })).toBeDisabled();
    await wait(60_000);
    expect(screen.getByRole('timer')).toHaveTextContent('24:00');
    await userEvent.click(screen.getByRole('button', { name: 'Pausar' }));
    expect(screen.getByRole('button', { name: 'Reanudar' })).toBeInTheDocument();
    await wait(120_000);
    expect(screen.getByRole('timer')).toHaveTextContent('24:00');
    expect(screen.getByRole('button', { name: 'Aumentar Horas' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Reiniciar sesión' }));
    expect(screen.getByRole('timer')).toHaveTextContent('25:00');
    expect(screen.getByRole('button', { name: 'Iniciar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aumentar Horas' })).toBeEnabled();
  });

  it('chains focus, break and the next session by itself and logs each focus session', async () => {
    localStorage.setItem(
      PLAN_KEY,
      JSON.stringify({ focusMinutes: 2, sessions: 2, breakMinutes: 1 }),
    );
    const { fetchMock } = installFakeApi();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderPomodoro();
    await userEvent.click(await screen.findByRole('button', { name: 'Iniciar' }));
    await wait(2 * 60_000 + 500);
    await vi.waitFor(() => expect(screen.getByText('Descanso')).toBeInTheDocument());
    expect(screen.getByRole('timer')).toHaveTextContent(/^(00:59|01:00)$/);
    expect(screen.getByRole('button', { name: 'Pausar' })).toBeInTheDocument();
    await wait(60_000);
    await vi.waitFor(() => expect(screen.getByText('Sesión 2 de 2')).toBeInTheDocument());
    expect(screen.getByText('Enfoque')).toBeInTheDocument();
    await wait(2 * 60_000);
    await vi.waitFor(() => expect(screen.getByText('Pomodoro terminado')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Iniciar' })).toBeInTheDocument();
    await vi.waitFor(() => expect(loggedMinutes(fetchMock).map((x) => x.minutes)).toEqual([2, 2]));
  });

  it('«End» logs the minutes spent so far and survives a reload', async () => {
    const { fetchMock } = installFakeApi();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const first = renderPomodoro();
    await userEvent.click(await screen.findByRole('button', { name: 'Iniciar' }));
    await wait(3 * 60_000);
    await userEvent.click(screen.getByRole('button', { name: 'Pausar' }));
    first.unmount();

    renderPomodoro();
    expect(await screen.findByRole('timer')).toHaveTextContent('22:00');
    expect(screen.getByRole('button', { name: 'Reanudar' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Terminar' }));
    expect(screen.getByText('Pomodoro terminado')).toBeInTheDocument();
    expect(screen.getByRole('timer')).toHaveTextContent('00:00');
    await vi.waitFor(() =>
      expect(loggedMinutes(fetchMock)).toEqual([expect.objectContaining({ minutes: 3 })]),
    );
  });

  it('drops an invalid saved state', async () => {
    localStorage.setItem(STATE_KEY, JSON.stringify({ plan: { focusMinutes: 999 }, session: 1 }));
    installFakeApi();
    renderPomodoro();
    expect(await screen.findByRole('timer')).toHaveTextContent('25:00');
  });

  it('the round + button shows lists and tasks; goals count and «Goals only»', async () => {
    const { tasks } = installFakeApi({
      lists: [makeList('l1', 'Entrada', 'a0', { inbox: true }), makeList('l2', 'Casa', 'a1')],
      tasks: [
        makeTask('t1', 'Ensayo', 'a001'),
        makeTask('t2', 'Correo', 'a002'),
        { ...makeTask('t3', 'Barrer', 'a003'), listId: 'l2' },
      ],
    });
    renderPomodoro();
    const plus = await screen.findByRole('button', { name: 'Mostrar tareas' });
    expect(plus).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(plus);
    const minus = screen.getByRole('button', { name: 'Ocultar tareas' });
    expect(minus).toHaveAttribute('aria-expanded', 'true');
    const panel = screen.getByRole('region', { name: 'Tareas de la sesión' });
    expect(minus).toHaveAttribute('aria-controls', panel.id);
    await within(panel).findByRole('checkbox', { name: 'Completar «Ensayo»' });

    await userEvent.click(
      within(panel).getByRole('button', { name: 'Marcar «Ensayo» como objetivo' }),
    );
    await userEvent.selectOptions(within(panel).getByLabelText('Lista'), 'l2');
    await userEvent.click(
      await within(panel).findByRole('button', { name: 'Marcar «Barrer» como objetivo' }),
    );
    expect(within(panel).getByText('0 de 2 completadas')).toBeInTheDocument();

    await userEvent.click(within(panel).getByRole('radio', { name: 'Solo objetivos' }));
    const goals = within(panel).getByRole('list', { name: 'Solo objetivos' });
    expect(
      within(goals)
        .getAllByRole('checkbox')
        .map((c) => c.getAttribute('aria-label')),
    ).toEqual(['Completar «Ensayo»', 'Completar «Barrer»']);
    await userEvent.click(within(goals).getByRole('checkbox', { name: 'Completar «Barrer»' }));
    await vi.waitFor(() => expect(tasks.find((x) => x.id === 't3')!.completed).toBe(true));
    expect(within(panel).getByText('1 de 2 completadas')).toBeInTheDocument();
    expect(
      within(panel).getByRole('progressbar', { name: 'Objetivos completados' }),
    ).toHaveAttribute('aria-valuenow', '50');

    // A title opens the task detail modal.
    await userEvent.click(within(goals).getByRole('button', { name: 'Editar «Ensayo»' }));
    expect(screen.getByRole('dialog', { name: 'Ensayo' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // Goals persist with the Pomodoro.
    expect(JSON.parse(localStorage.getItem(STATE_KEY)!).goalTaskIds).toEqual(['t1', 't3']);
    await userEvent.click(minus);
    expect(screen.queryByRole('region', { name: 'Tareas de la sesión' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mostrar tareas' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('/focus?task=<id> adds that task to the goals and logs its sessions on it', async () => {
    localStorage.setItem(
      PLAN_KEY,
      JSON.stringify({ focusMinutes: 1, sessions: 1, breakMinutes: 0 }),
    );
    const { fetchMock } = installFakeApi({ tasks: [makeTask('t1', 'Ensayo', 'a001')] });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderPomodoro('/focus?task=t1');
    const panel = await screen.findByRole('region', { name: 'Tareas de la sesión' });
    expect(await within(panel).findByText('0 de 1 completadas')).toBeInTheDocument();
    expect(
      await within(panel).findByRole('button', { name: 'Quitar «Ensayo» de los objetivos' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Iniciar' }));
    await wait(61_000);
    await vi.waitFor(() =>
      expect(loggedMinutes(fetchMock)).toEqual([
        { minutes: 1, taskId: 't1', day: expect.any(String) },
      ]),
    );
  });

  it('Space starts and pauses when no control has the focus', async () => {
    installFakeApi();
    renderPomodoro();
    await screen.findByRole('button', { name: 'Iniciar' });
    (document.activeElement as HTMLElement | null)?.blur();
    await userEvent.keyboard(' ');
    expect(screen.getByRole('button', { name: 'Pausar' })).toBeInTheDocument();
    await userEvent.keyboard(' ');
    expect(screen.getByRole('button', { name: 'Reanudar' })).toBeInTheDocument();
  });
});
