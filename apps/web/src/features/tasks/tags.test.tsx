import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import i18n from '../../i18n';
import { installFakeApi, makeTask } from '../../test/fakeApi';

function renderList() {
  return render(
    <MemoryRouter initialEntries={['/lists/l1']}>
      <App />
    </MemoryRouter>,
  );
}

async function openDetail() {
  await userEvent.click(await screen.findByRole('button', { name: 'Editar «Uno»' }));
  return screen.findByRole('region', { name: 'Etiquetas' });
}

async function createTag(section: HTMLElement, name: string, color: string) {
  await userEvent.type(within(section).getByLabelText('Nombre de la etiqueta'), name);
  await userEvent.click(within(section).getByRole('radio', { name: `Color ${color}` }));
  await userEvent.click(within(section).getByRole('button', { name: 'Crear etiqueta' }));
  await within(section).findByRole('checkbox', { name: `Etiqueta «${name}»` });
}

describe('tags', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('creating a tag with a color lists it in the section and assigns it', async () => {
    const { tags } = installFakeApi({ tasks: [makeTask('t1', 'Uno', 'a001')] });
    renderList();
    const section = await openDetail();
    await createTag(section, 'Casa', 'azul');

    expect(tags).toEqual([expect.objectContaining({ name: 'Casa', color: '#1e88e5' })]);
    expect(within(section).getByRole('checkbox', { name: 'Etiqueta «Casa»' })).toBeChecked();
    expect(within(section).getByLabelText('Nombre de la etiqueta')).toHaveValue('');
  });

  it('assigning two tags shows both chips with their background color', async () => {
    installFakeApi({
      tasks: [makeTask('t1', 'Uno', 'a001')],
      tags: [
        { id: 'g1', name: 'Casa', color: '#e53935', createdAt: '2026-01-01T00:00:00Z' },
        { id: 'g2', name: 'Trabajo', color: '#43a047', createdAt: '2026-01-02T00:00:00Z' },
      ],
    });
    renderList();
    const section = await openDetail();
    await userEvent.click(
      await within(section).findByRole('checkbox', { name: 'Etiqueta «Casa»' }),
    );
    await userEvent.click(within(section).getByRole('checkbox', { name: 'Etiqueta «Trabajo»' }));

    const chips = within(screen.getByRole('list', { name: 'Etiquetas de la tarea' }));
    expect(await chips.findByText('Trabajo')).toHaveStyle({ backgroundColor: '#43a047' });
    expect(chips.getByText('Casa')).toHaveStyle({ backgroundColor: '#e53935' });
  });

  it('deleting a tag removes its chip from the row and the task stays', async () => {
    const { tags, tasks } = installFakeApi({
      tasks: [
        {
          ...makeTask('t1', 'Uno', 'a001'),
          tags: [{ id: 'g1', name: 'Casa', color: '#e53935' }],
        },
      ],
      tags: [{ id: 'g1', name: 'Casa', color: '#e53935', createdAt: '2026-01-01T00:00:00Z' }],
    });
    renderList();
    const section = await openDetail();
    expect(screen.getByRole('list', { name: 'Etiquetas de la tarea' })).toHaveTextContent('Casa');

    await userEvent.click(
      await within(section).findByRole('button', { name: 'Borrar etiqueta «Casa»' }),
    );
    expect(await screen.findByRole('button', { name: 'Editar «Uno»' })).toBeInTheDocument();
    expect(screen.queryByText('Casa')).not.toBeInTheDocument();
    expect(tags).toHaveLength(0);
    expect(tasks).toHaveLength(1);
  });
});
