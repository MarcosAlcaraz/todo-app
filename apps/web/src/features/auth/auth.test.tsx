import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import i18n from '../../i18n';

type Handler = (url: string, init?: RequestInit) => Response;

function stubApi(handler: Handler) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => Promise.resolve(handler(url, init)));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const user = { id: 'u1', username: 'ana.lopez', role: 'user', welcomeDismissed: true };

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

async function fillAndSubmit(button: string) {
  await userEvent.type(await screen.findByLabelText('Usuario'), 'ana.lopez');
  await userEvent.type(screen.getByLabelText('Contraseña'), 'correct horse battery');
  await userEvent.click(screen.getByRole('button', { name: button }));
}

describe('register and login screens', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('valid registration navigates to the protected task list home', async () => {
    const fetchMock = stubApi((url) => {
      if (url.endsWith('/auth/register')) return json(201, { user });
      return json(401, { error: 'unauthorized' });
    });
    renderAt('/register');
    await fillAndSubmit('Registrarme');
    expect(await screen.findByTestId('task-list-home')).toBeInTheDocument();
    const register = fetchMock.mock.calls.find(([u]) => u.endsWith('/auth/register'));
    expect(JSON.parse(register?.[1]?.body as string)).toMatchObject({
      username: 'ana.lopez',
      password: 'correct horse battery',
    });
  });

  it.each([
    [409, 'username_taken', 'Ese nombre de usuario ya está en uso.'],
    [422, 'invalid_input', /Revisa los datos/],
  ])('registration error %i shows a message and stays on the form', async (status, code, text) => {
    stubApi((url) =>
      url.endsWith('/auth/register') ? json(status, { error: code }) : json(401, {}),
    );
    renderAt('/register');
    await fillAndSubmit('Registrarme');
    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.queryByTestId('task-list-home')).not.toBeInTheDocument();
  });

  it('login shows a generic message on 401 and signed-out visitors of / go to /login', async () => {
    const fetchMock = stubApi((url) => {
      if (url.endsWith('/auth/login')) return json(401, { error: 'invalid_credentials' });
      if (url.endsWith('/auth/session')) return json(200, { user: null });
      return json(401, {});
    });
    renderAt('/');
    expect(await screen.findByRole('heading', { level: 2, name: 'Iniciar sesión' })).toBeVisible();
    // The anonymous session check never hits /me, whose 401 would log a console error (AC-10.1.3).
    const urls = fetchMock.mock.calls.map(([u]) => u);
    expect(urls.some((u) => u.endsWith('/auth/session'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/me'))).toBe(false);
    await fillAndSubmit('Entrar');
    expect(await screen.findByRole('alert')).toHaveTextContent('Usuario o contraseña incorrectos.');
  });
});
