import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import i18n from '../../i18n';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const base = { id: 'u1', username: 'ana.lopez', role: 'user' };

function stubApi(sessionUser: unknown, dismiss: () => Response) {
  const fetchMock = vi.fn((url: string) => {
    if (url.endsWith('/auth/session')) return Promise.resolve(json(200, { user: sessionUser }));
    if (url.endsWith('/me/welcome/dismiss')) return Promise.resolve(dismiss());
    return Promise.resolve(json(401, {}));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderHome() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <App />
    </MemoryRouter>,
  );
}

describe('welcome screen', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('shows text, repo link and Continue; Continue calls the API and shows the list', async () => {
    const fetchMock = stubApi({ ...base, welcomeDismissed: false }, () =>
      json(200, { user: { ...base, welcomeDismissed: true } }),
    );
    renderHome();
    const welcome = await screen.findByTestId('welcome');
    expect(welcome).toHaveTextContent('proyecto de Fernando Alcaraz');
    const link = screen.getByRole('link', { name: /repositorio/i });
    expect(link).toHaveAttribute('href', 'https://github.com/MarcosAlcaraz/todo-app');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.queryByTestId('task-list-home')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByTestId('task-list-home')).toBeInTheDocument();
    expect(screen.queryByTestId('welcome')).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([u]) => u.endsWith('/me/welcome/dismiss'))).toBe(true);
  });

  it('goes straight to the list when already dismissed', async () => {
    stubApi({ ...base, welcomeDismissed: true }, () => json(500, {}));
    renderHome();
    expect(await screen.findByTestId('task-list-home')).toBeInTheDocument();
    expect(screen.queryByTestId('welcome')).not.toBeInTheDocument();
  });

  it('shows a generic error and stays on the welcome when dismissing fails', async () => {
    stubApi({ ...base, welcomeDismissed: false }, () => json(500, { error: 'boom' }));
    renderHome();
    await userEvent.click(await screen.findByRole('button', { name: 'Continuar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Algo salió mal');
    expect(screen.getByTestId('welcome')).toBeInTheDocument();
  });
});
