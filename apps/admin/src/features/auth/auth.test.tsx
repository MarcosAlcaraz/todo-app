import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import i18n from '../../i18n';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

function stubApi(handler: (url: string) => Response) {
  const fetchMock = vi.fn((url: string) => Promise.resolve(handler(url)));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

async function signIn() {
  await userEvent.type(await screen.findByLabelText('Usuario'), 'ana.lopez');
  await userEvent.type(screen.getByLabelText('Contraseña'), 'correct horse battery');
  await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
}

describe('admin sign-in flow', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('signed-out visitors of / go to /login without calling a protected route', async () => {
    const fetchMock = stubApi((url) =>
      url.endsWith('/auth/admin/session') ? json(200, { user: null }) : json(401, {}),
    );
    renderAt('/');
    expect(await screen.findByRole('heading', { level: 2, name: 'Iniciar sesión' })).toBeVisible();
    expect(fetchMock.mock.calls.map(([u]) => u).some((u) => u.includes('/admin/users'))).toBe(
      false,
    );
  });

  it('a 403 forbidden login shows the access-denied screen', async () => {
    stubApi((url) => {
      if (url.endsWith('/auth/admin/login')) return json(403, { error: 'forbidden' });
      return json(200, { user: null });
    });
    renderAt('/login');
    await signIn();
    expect(await screen.findByTestId('access-denied')).toHaveTextContent('Acceso denegado');
  });

  it('a 401 login shows a generic message and stays on the form', async () => {
    stubApi((url) => {
      if (url.endsWith('/auth/admin/login')) return json(401, { error: 'invalid_credentials' });
      return json(200, { user: null });
    });
    renderAt('/login');
    await signIn();
    expect(await screen.findByRole('alert')).toHaveTextContent('Usuario o contraseña incorrectos.');
  });
});
