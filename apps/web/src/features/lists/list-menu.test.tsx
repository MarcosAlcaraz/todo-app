import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import i18n from '../../i18n';
import { installFakeApi, makeList } from '../../test/fakeApi';

describe('context menu of a list (header-subtareas-cuenta)', () => {
  beforeEach(() => i18n.changeLanguage('es'));
  afterEach(() => vi.unstubAllGlobals());

  const setup = async (extra = {}) => {
    const fake = installFakeApi({
      lists: [makeList('l1', 'Tareas', 'a0'), makeList('l2', 'Casa', 'a1', extra)],
    });
    render(
      <MemoryRouter initialEntries={['/lists/l1']}>
        <App />
      </MemoryRouter>,
    );
    return { ...fake, link: await screen.findByRole('link', { name: /Casa/ }) };
  };

  it('a right click opens the list options; Escape closes them', async () => {
    const { link } = await setup();
    // `false`: the browser's own menu was prevented.
    expect(fireEvent.contextMenu(link, { clientX: 40, clientY: 60 })).toBe(false);
    const menu = screen.getByRole('menu', { name: 'Opciones de «Casa»' });
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((x) => x.textContent),
    ).toEqual(['Renombrar', 'Compartir', 'Opciones de la lista', 'Archivar lista', 'Borrar']);
    expect(within(menu).getByRole('menuitem', { name: 'Renombrar' })).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(within(menu).getByRole('menuitem', { name: 'Compartir' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('changes the colour of a list that is not open', async () => {
    const { link, fetchMock } = await setup();
    fireEvent.contextMenu(link);
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Color rojo' }));
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => String(url).endsWith('/lists/l2') && init?.method === 'PATCH',
        ),
      ).toBe(true),
    );
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('«Opciones de la lista» opens in a modal, without leaving the open list', async () => {
    await setup();
    const opened = screen.getByRole('heading', { level: 2, name: 'Tareas' });
    const more = screen.getByRole('button', { name: 'Opciones de «Casa»' });
    await userEvent.click(more);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Opciones de la lista' }));
    const dialog = await screen.findByRole('dialog', { name: 'Opciones de «Casa»' });
    expect(within(dialog).getByRole('group', { name: 'Color' })).toBeInTheDocument();
    expect(opened).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('on a list shared with me only my own actions show', async () => {
    const { link } = await setup({ role: 'member', ownerName: 'beto', memberCount: 1 });
    fireEvent.contextMenu(link);
    const menu = screen.getByRole('menu');
    expect(within(menu).queryByRole('menuitem', { name: 'Renombrar' })).toBeNull();
    expect(within(menu).queryByRole('menuitem', { name: 'Borrar' })).toBeNull();
    expect(within(menu).queryByRole('menuitemradio')).toBeNull();
    expect(within(menu).getByRole('menuitem', { name: 'Archivar lista' })).toBeInTheDocument();
  });
});
