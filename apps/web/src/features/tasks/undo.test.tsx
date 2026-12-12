import { render, screen } from '@testing-library/react';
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

describe('undo', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('undoing a delete brings the task back and never calls the API', async () => {
    const { fetchMock, tasks } = installFakeApi({ tasks: [makeTask('t1', 'Uno', 'a001')] });
    renderList();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar «Uno»' }));
    await userEvent.click(screen.getByRole('button', { name: 'Borrar tarea' }));
    expect(screen.queryByRole('button', { name: 'Editar «Uno»' })).not.toBeInTheDocument();
    expect(screen.getByText('«Uno» eliminada')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(await screen.findByRole('button', { name: 'Editar «Uno»' })).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, i]) => i?.method === 'DELETE')).toBe(false);
    expect(tasks).toHaveLength(1);
  });

  it('the delete is sent when the notice times out', async () => {
    const { tasks } = installFakeApi({ tasks: [makeTask('t1', 'Uno', 'a001')] });
    renderList();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar «Uno»' }));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await userEvent.click(screen.getByRole('button', { name: 'Borrar tarea' }));
    vi.advanceTimersByTime(5100);
    await vi.waitFor(() => expect(tasks).toHaveLength(0));
    await vi.waitFor(() => expect(screen.queryByText('«Uno» eliminada')).not.toBeInTheDocument());
  });

  it('undoing a completion reopens the task', async () => {
    const { tasks } = installFakeApi({ tasks: [makeTask('t1', 'Uno', 'a001')] });
    renderList();
    await userEvent.click(await screen.findByRole('checkbox', { name: /Uno/ }));
    await vi.waitFor(() => expect(tasks[0]!.completed).toBe(true));
    await userEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    await vi.waitFor(() => expect(tasks[0]!.completed).toBe(false));
  });
});
