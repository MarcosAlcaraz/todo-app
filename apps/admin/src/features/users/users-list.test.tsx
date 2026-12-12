import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import i18n from '../../i18n';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const admin = { id: 'a1', username: 'root', role: 'admin', mustChangePassword: false };
const row = (id: string, username: string, lastAccessAt: string | null) => ({
  id,
  username,
  role: 'user',
  status: 'active',
  createdAt: '2026-12-01T10:00:00.000Z',
  lastAccessAt,
});

function stubApi(onUsers: (params: URLSearchParams) => Response) {
  const fetchMock = vi.fn((url: string) => {
    if (url.endsWith('/auth/admin/session')) return Promise.resolve(json(200, { user: admin }));
    if (url.includes('/admin/users?')) {
      return Promise.resolve(onUsers(new URL(url, 'http://x').searchParams));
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

describe('users list', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('shows the five columns, "Nunca" for no access and the page total', async () => {
    stubApi(() =>
      json(200, {
        items: [row('u1', 'ana', '2026-12-05T08:30:00.000Z'), row('u2', 'beto', null)],
        page: 1,
        pageSize: 20,
        total: 45,
      }),
    );
    renderHome();
    const table = await screen.findByRole('table');
    for (const col of ['Usuario', 'Rol', 'Estado', 'Fecha de alta', 'Último acceso']) {
      expect(within(table).getByRole('columnheader', { name: col })).toBeVisible();
    }
    expect(within(table).getByRole('row', { name: /beto.*Nunca/ })).toBeVisible();
    expect(screen.getByText('Página 1 de 3 (45 usuarios)')).toBeVisible();
  });

  it('searching sends q, goes back to page 1 and shows only matches', async () => {
    const fetchMock = stubApi((p) =>
      p.get('q') === 'an'
        ? json(200, { items: [row('u1', 'ana', null)], page: 1, pageSize: 20, total: 1 })
        : json(200, {
            items: [row('u1', 'ana', null), row('u2', 'beto', null)],
            page: Number(p.get('page')),
            pageSize: 20,
            total: 40,
          }),
    );
    renderHome();
    await screen.findByText('beto');
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await screen.findByText('Página 2 de 2 (40 usuarios)');
    await userEvent.type(screen.getByLabelText('Buscar'), 'an');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar usuario' }));
    await screen.findByText('Página 1 de 1 (1 usuarios)');
    expect(screen.queryByText('beto')).not.toBeInTheDocument();
    const last = fetchMock.mock.calls.at(-1)?.[0] ?? '';
    expect(last).toContain('page=1');
    expect(last).toContain('q=an');
  });

  it('shows an empty state when nothing matches', async () => {
    stubApi(() => json(200, { items: [], page: 1, pageSize: 20, total: 0 }));
    renderHome();
    expect(await screen.findByText('No hay usuarios que coincidan.')).toBeVisible();
  });
});
