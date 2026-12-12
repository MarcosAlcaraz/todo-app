import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import i18n from '../../i18n';
import { installFakeApi } from '../../test/fakeApi';

describe('settings', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('saves the default reminder with this device zone', async () => {
    const { fetchMock } = installFakeApi();
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <App />
      </MemoryRouter>,
    );
    const select = await screen.findByLabelText('Recordatorio por defecto');
    await vi.waitFor(() => expect(select).toBeEnabled());
    await userEvent.selectOptions(select, '15');
    await vi.waitFor(() => expect(select).toHaveValue('15'));
    const call = fetchMock.mock.calls.find(
      ([url, init]) => String(url).endsWith('/me/preferences') && init?.method === 'PATCH',
    );
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({
      defaultReminderMinutes: 15,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
    expect(screen.getByRole('link', { name: 'Cambiar contraseña' })).toBeInTheDocument();
  });
});

describe('backup', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('imports a backup file and reports what was added', async () => {
    const { fetchMock } = installFakeApi();
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <App />
      </MemoryRouter>,
    );
    const backup = { format: 'its-done-export', version: 1, exportedAt: '', lists: [], tags: [] };
    const file = new File([JSON.stringify(backup)], 'copia.json', { type: 'application/json' });
    await userEvent.upload(await screen.findByLabelText('Importar una copia (JSON)'), file);
    expect(
      await screen.findByText('Importado: 2 listas, 5 tareas y 1 etiquetas nuevas.'),
    ).toBeInTheDocument();
    const call = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/me/import'));
    expect(JSON.parse(String(call?.[1]?.body))).toEqual(backup);
  });

  it('refuses a file that is not JSON', async () => {
    installFakeApi();
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <App />
      </MemoryRouter>,
    );
    const file = new File(['hola'], 'copia.json', { type: 'application/json' });
    await userEvent.upload(await screen.findByLabelText('Importar una copia (JSON)'), file);
    expect(await screen.findByRole('alert')).toHaveTextContent('El archivo no es un JSON válido.');
  });
});

describe('sessions', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('lists devices and ends another one', async () => {
    const { fetchMock } = installFakeApi();
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/Firefox · Linux/)).toBeInTheDocument();
    expect(screen.getByText(/este dispositivo/)).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Cerrar la sesión de Pixel 8 · Android 15' }),
    );
    await vi.waitFor(() => expect(screen.queryByText(/Pixel 8/)).not.toBeInTheDocument());
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) => String(url).endsWith('/me/sessions/s2') && init?.method === 'DELETE',
      ),
    ).toBe(true);
  });
});
