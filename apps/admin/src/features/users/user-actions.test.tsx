import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import i18n from '../../i18n';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const admin = { id: 'a1', username: 'root', role: 'admin', mustChangePassword: false };
const mk = (id: string, username: string, role = 'user') => ({
  id,
  username,
  role,
  status: 'active',
  createdAt: '2026-12-01T10:00:00.000Z',
  lastAccessAt: null,
});

function stubApi(extra: (url: string, init?: RequestInit) => Response | undefined) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (url.endsWith('/auth/admin/session')) return Promise.resolve(json(200, { user: admin }));
    const custom = extra(url, init);
    if (custom) return Promise.resolve(custom);
    if (url.includes('/admin/users?')) {
      return Promise.resolve(
        json(200, {
          items: [mk('a1', 'root', 'admin'), mk('u1', 'ana')],
          page: 1,
          pageSize: 20,
          total: 2,
        }),
      );
    }
    return Promise.resolve(json(404, {}));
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

describe('user actions', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('reset shows the temporary password once and drops it from the DOM when closed', async () => {
    stubApi((url) =>
      url.endsWith('/admin/users/u1/reset-password')
        ? json(200, { temporaryPassword: 'Tmp-Pass-Abc123xyz' })
        : undefined,
    );
    renderHome();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Restablecer la contraseña de ana' }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Tmp-Pass-Abc123xyz');
    expect(dialog).toHaveTextContent('no se volverá a mostrar');
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText('Tmp-Pass-Abc123xyz')).not.toBeInTheDocument();
  });

  it('delete requires typing the username and own-account buttons are disabled', async () => {
    const fetchMock = stubApi((url, init) =>
      init?.method === 'DELETE' && url.endsWith('/admin/users/u1')
        ? new Response(null, { status: 204 })
        : undefined,
    );
    renderHome();
    expect(await screen.findByRole('button', { name: 'Borrar a root' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Borrar a ana' }));
    const confirm = screen.getByRole('button', { name: 'Borrar definitivamente' });
    expect(confirm).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Escribe ana para confirmar'), 'ana');
    await userEvent.click(confirm);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const del = fetchMock.mock.calls.find(([, i]) => i?.method === 'DELETE');
    expect(JSON.parse(del?.[1]?.body as string)).toEqual({ confirmUsername: 'ana' });
  });

  it('a 409 is shown as a message', async () => {
    stubApi((url) =>
      url.endsWith('/admin/users/u1/role') ? json(409, { error: 'last_admin' }) : undefined,
    );
    renderHome();
    await userEvent.click(await screen.findByRole('button', { name: 'Hacer administrador a ana' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Debe quedar al menos un administrador activo.',
    );
  });
});
