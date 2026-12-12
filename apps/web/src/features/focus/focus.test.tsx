import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import i18n from '../../i18n';
import { installFakeApi, makeTask } from '../../test/fakeApi';

function renderFocus(path = '/focus') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe('focus timer', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('es');
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('runs a round on the chosen task and logs it when it ends', async () => {
    const task = { ...makeTask('t1', 'Ensayo', 'a001'), dueDate: '2000-01-01' };
    const { fetchMock } = installFakeApi({ tasks: [task] });
    renderFocus('/focus?task=t1');
    await userEvent.click(await screen.findByRole('button', { name: '15 min' }));
    expect(screen.getByRole('timer')).toHaveTextContent('15:00');
    await vi.waitFor(() => expect(screen.getByLabelText('Tarea')).toHaveValue('t1'));

    vi.useFakeTimers({ shouldAdvanceTime: true });
    await userEvent.click(screen.getByRole('button', { name: 'Empezar' }));
    expect(screen.getByRole('button', { name: 'Pausar' })).toBeInTheDocument();
    await act(async () => {
      vi.advanceTimersByTime(15 * 60_000 + 1000);
    });
    await vi.waitFor(() => expect(screen.getByText('Descanso')).toBeInTheDocument());
    expect(screen.getByRole('timer')).toHaveTextContent('05:00');
    const call = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/focus/sessions'));
    expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({ minutes: 15, taskId: 't1' });
    expect(screen.getByText('1 ronda completada')).toBeInTheDocument();
  });

  it('keeps a paused timer across reloads', async () => {
    installFakeApi();
    const first = renderFocus();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await userEvent.click(await screen.findByRole('button', { name: 'Empezar' }));
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    await userEvent.click(screen.getByRole('button', { name: 'Pausar' }));
    first.unmount();
    renderFocus();
    expect(await screen.findByRole('timer')).toHaveTextContent('24:00');
    expect(screen.getByRole('button', { name: 'Seguir' })).toBeInTheDocument();
  });
});
