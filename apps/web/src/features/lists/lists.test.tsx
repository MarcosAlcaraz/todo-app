import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import i18n from '../../i18n';
import { installFakeApi } from '../../test/fakeApi';

function renderHome() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <App />
    </MemoryRouter>,
  );
}

const calls = (fetchMock: ReturnType<typeof installFakeApi>['fetchMock'], method: string) =>
  fetchMock.mock.calls.filter(([, init]) => (init?.method ?? 'GET') === method);

describe('lists', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('shows the initial list Tareas and opens it from /', async () => {
    installFakeApi();
    renderHome();
    expect(await screen.findByRole('link', { name: 'Tareas' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByTestId('task-list-home')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 2, name: 'Tareas' })).toBeInTheDocument();
  });

  it('creates and renames a list through the API', async () => {
    const { fetchMock } = installFakeApi();
    renderHome();
    await screen.findByRole('link', { name: 'Tareas' });

    await userEvent.click(screen.getByRole('button', { name: 'Nueva lista' }));
    await userEvent.type(screen.getByLabelText('Nombre de la nueva lista'), 'Compras{Enter}');
    expect(await screen.findByRole('link', { name: 'Compras' })).toBeInTheDocument();
    expect(JSON.parse(calls(fetchMock, 'POST')[0]![1]!.body as string)).toEqual({
      name: 'Compras',
    });

    await userEvent.click(screen.getByRole('button', { name: 'Opciones de «Compras»' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Renombrar' }));
    const input = screen.getByLabelText('Nuevo nombre de la lista');
    await userEvent.clear(input);
    await userEvent.type(input, 'Super{Enter}');
    expect(await screen.findByRole('link', { name: 'Super' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Compras' })).not.toBeInTheDocument();
    expect(JSON.parse(calls(fetchMock, 'PATCH')[0]![1]!.body as string)).toEqual({ name: 'Super' });
  });

  it('deleting requires confirmation and cancelling keeps the list', async () => {
    const { fetchMock } = installFakeApi();
    renderHome();
    await screen.findByRole('link', { name: 'Tareas' });

    await userEvent.click(screen.getByRole('button', { name: 'Opciones de «Tareas»' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Borrar' }));
    const dialog = screen.getByRole('alertdialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(calls(fetchMock, 'DELETE')).toHaveLength(0);
    expect(screen.getByRole('link', { name: 'Tareas' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Opciones de «Tareas»' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Borrar' }));
    await userEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Borrar lista' }),
    );
    expect(await screen.findByText('No tienes listas todavía.')).toBeInTheDocument();
    expect(calls(fetchMock, 'DELETE')).toHaveLength(1);
    // A body-less DELETE must not claim a JSON body: Fastify answers 400 FST_ERR_CTP_EMPTY_JSON_BODY.
    expect(new Headers(calls(fetchMock, 'DELETE')[0]![1]!.headers).has('Content-Type')).toBe(false);
    expect(screen.queryByRole('link', { name: 'Tareas' })).not.toBeInTheDocument();
  });
});
