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

describe('star', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('clicking the star marks the task and a second click removes it', async () => {
    const { tasks } = installFakeApi({ tasks: [makeTask('t1', 'Uno', 'a001')] });
    renderList();
    const star = await screen.findByRole('button', { name: 'Marcar como importante «Uno»' });
    expect(star).toHaveAttribute('aria-pressed', 'false');
    expect(star).toHaveTextContent('☆');

    await userEvent.click(star);
    const on = await screen.findByRole('button', { name: 'Quitar importancia de «Uno»' });
    expect(on).toHaveAttribute('aria-pressed', 'true');
    expect(on).toHaveTextContent('★');
    expect(tasks[0]!.starred).toBe(true);

    await userEvent.click(on);
    const off = await screen.findByRole('button', { name: 'Marcar como importante «Uno»' });
    expect(off).toHaveAttribute('aria-pressed', 'false');
    expect(off).toHaveTextContent('☆');
    expect(tasks[0]!.starred).toBe(false);
  });

  it('an API failure shows the notice and keeps the star unchanged', async () => {
    const { fetchMock } = installFakeApi({ tasks: [makeTask('t1', 'Uno', 'a001')] });
    const original = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((url: string, init?: RequestInit) =>
      init?.method === 'PATCH'
        ? Promise.resolve(new Response(JSON.stringify({ error: 'boom' }), { status: 500 }))
        : original(url, init),
    );
    renderList();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Marcar como importante «Uno»' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos completar la acción');
    expect(screen.getByRole('button', { name: 'Marcar como importante «Uno»' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });
});
