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
  return screen.findByRole('list', { name: 'Subtareas' });
}

async function addSubtask(title: string) {
  await userEvent.type(screen.getByLabelText('Agregar una subtarea'), `${title}{Enter}`);
  await within(screen.getByRole('dialog')).findByRole('checkbox', {
    name: `Completar subtarea «${title}»`,
  });
}

describe('subtasks', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('adding two subtasks lists them in order and the row shows 0/2', async () => {
    installFakeApi({ tasks: [makeTask('t1', 'Uno', 'a001')] });
    renderList();
    const list = await openDetail();
    await addSubtask('Primera');
    await addSubtask('Segunda');

    expect(screen.getByLabelText('Agregar una subtarea')).toHaveValue('');
    expect(
      within(list)
        .getAllByRole('checkbox')
        .map((c) => c.getAttribute('aria-label')),
    ).toEqual(['Completar subtarea «Primera»', 'Completar subtarea «Segunda»']);
    expect(screen.getByLabelText('Subtareas completadas: 0 de 2')).toHaveTextContent('0/2');
  });

  it('completing a subtask strikes it through and the row shows 1/2', async () => {
    installFakeApi({ tasks: [makeTask('t1', 'Uno', 'a001')] });
    renderList();
    await openDetail();
    await addSubtask('Primera');
    await addSubtask('Segunda');

    const dialog = within(screen.getByRole('dialog'));
    await userEvent.click(dialog.getByRole('checkbox', { name: 'Completar subtarea «Primera»' }));
    expect(await screen.findByLabelText('Subtareas completadas: 1 de 2')).toHaveTextContent('1/2');
    expect(dialog.getByText('Primera')).toHaveStyle({ textDecoration: 'line-through' });
    expect(dialog.getByText('Segunda')).not.toHaveStyle({ textDecoration: 'line-through' });
  });

  it('deleting a subtask updates the counter and the last one hides it', async () => {
    const { subtasks } = installFakeApi({ tasks: [makeTask('t1', 'Uno', 'a001')] });
    renderList();
    await openDetail();
    await addSubtask('Primera');
    await addSubtask('Segunda');

    await userEvent.click(screen.getByRole('button', { name: 'Borrar subtarea «Primera»' }));
    expect(await screen.findByLabelText('Subtareas completadas: 0 de 1')).toHaveTextContent('0/1');
    await userEvent.click(screen.getByRole('button', { name: 'Borrar subtarea «Segunda»' }));
    expect(screen.queryByLabelText(/Subtareas completadas/)).not.toBeInTheDocument();
    expect(subtasks).toHaveLength(0);
  });
});
