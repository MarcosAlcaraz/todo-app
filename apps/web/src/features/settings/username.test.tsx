import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../../App';
import i18n from '../../i18n';
import { installFakeApi } from '../../test/fakeApi';

beforeEach(() => i18n.changeLanguage('es'));
afterEach(() => vi.unstubAllGlobals());

it('changes the username, asking for the password', async () => {
  installFakeApi();
  render(
    <MemoryRouter initialEntries={['/settings']}>
      <App />
    </MemoryRouter>,
  );
  const name = await screen.findByLabelText('Usuario');
  expect(name).toHaveValue('ana.lopez');
  expect(screen.queryByLabelText('Contraseña actual')).not.toBeInTheDocument();
  await userEvent.clear(name);
  await userEvent.type(name, 'ana.nueva');
  await userEvent.type(screen.getByLabelText('Contraseña actual'), 'mala{Enter}');
  expect(await screen.findByRole('alert')).toHaveTextContent('La contraseña actual no es correcta');
  await userEvent.clear(screen.getByLabelText('Contraseña actual'));
  await userEvent.type(screen.getByLabelText('Contraseña actual'), 'correct-horse{Enter}');
  expect(await screen.findByText(/^Usuario cambiado/)).toBeInTheDocument();
  expect(name).toHaveValue('ana.nueva');
  expect(screen.queryByLabelText('Contraseña actual')).not.toBeInTheDocument();
});
