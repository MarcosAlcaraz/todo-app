import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import i18n from '../../i18n';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const mustChange = {
  id: 'u1',
  username: 'ana.lopez',
  role: 'user',
  mustChangePassword: true,
  welcomeDismissed: true,
};

function stubApi(changeStatus: number) {
  const fetchMock = vi.fn((url: string) => {
    if (url.endsWith('/auth/session')) return Promise.resolve(json(200, { user: mustChange }));
    if (url.endsWith('/auth/change-password')) {
      return Promise.resolve(
        changeStatus === 204
          ? new Response(null, { status: 204 })
          : json(changeStatus, { error: 'x' }),
      );
    }
    return Promise.resolve(json(401, {}));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function renderAndFill() {
  render(
    <MemoryRouter initialEntries={['/']}>
      <App />
    </MemoryRouter>,
  );
  await userEvent.type(await screen.findByLabelText('Contraseña actual'), 'Temporal-pass-123');
  await userEvent.type(screen.getByLabelText('Contraseña nueva'), 'a brand new passphrase');
  await userEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
}

describe('forced password change', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('redirects to /change-password while required and enters the home after changing it', async () => {
    const fetchMock = stubApi(204);
    await renderAndFill();
    expect(await screen.findByTestId('task-list-home')).toBeInTheDocument();
    const call = fetchMock.mock.calls.find(([u]) => u.endsWith('/auth/change-password'));
    expect(call).toBeDefined();
  });

  it('shows a message on 401 and stays on the screen', async () => {
    stubApi(401);
    await renderAndFill();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'La contraseña actual no es correcta.',
    );
    expect(screen.queryByTestId('task-list-home')).not.toBeInTheDocument();
  });
});
