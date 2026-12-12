import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import i18n from '../../i18n';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const admin = { id: 'a1', username: 'root', role: 'admin', mustChangePassword: false };
const backup = {
  id: 'todo-20261211-030000',
  kind: 'todo',
  createdAt: '2026-12-11T03:00:00.000Z',
  sizeBytes: 4352,
};

function stubApi() {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (url.endsWith('/auth/admin/session')) return Promise.resolve(json(200, { user: admin }));
    if (url.endsWith('/admin/backups') && !init?.method) {
      return Promise.resolve(json(200, { backups: [backup] }));
    }
    if (url.endsWith('/admin/backups/todo-20261211-030000/restore')) {
      return Promise.resolve(
        json(200, { restored: backup.id, safetyCopy: 'prerestore-20261211-150000' }),
      );
    }
    return Promise.resolve(json(404, {}));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('backups page', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('lists the copies and restores one only after typing its id', async () => {
    const fetchMock = stubApi();
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/backups']}>
        <App />
      </MemoryRouter>,
    );

    const table = await screen.findByRole('table', { name: 'Copias guardadas en el servidor' });
    expect(within(table).getByText('Diario')).toBeInTheDocument();
    expect(within(table).getByText('4,3 KB')).toBeInTheDocument();

    await user.click(within(table).getByRole('button', { name: /Restaurar la copia del/ }));
    const dialog = screen.getByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'Restaurar' });
    expect(confirm).toBeDisabled();

    await user.type(within(dialog).getByLabelText(/Escribe todo-20261211-030000/), 'todo-2026');
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByLabelText(/Escribe/), '1211-030000');
    await user.click(confirm);

    expect(await within(dialog).findByRole('status')).toHaveTextContent(
      'prerestore-20261211-150000',
    );
    const call = fetchMock.mock.calls.find(([u]) => String(u).endsWith('/restore'));
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ confirm: 'todo-20261211-030000' });
  });
});
