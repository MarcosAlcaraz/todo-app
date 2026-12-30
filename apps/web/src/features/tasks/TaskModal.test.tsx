import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import i18n from '../../i18n';
import { installFakeApi, makeTask } from '../../test/fakeApi';

function renderList(path = '/lists/l1') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

const noDialog = () =>
  vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

describe('task detail modal (change task-detail-modal)', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('opens a modal named after the task instead of expanding the row', async () => {
    installFakeApi({ tasks: [makeTask('t1', 'Llamar', 'a000')] });
    renderList();
    const opener = await screen.findByRole('button', { name: 'Editar «Llamar»' });
    expect(opener).toHaveAttribute('aria-haspopup', 'dialog');
    expect(opener).not.toHaveAttribute('aria-expanded');
    await userEvent.click(opener);

    const dialog = screen.getByRole('dialog', { name: 'Llamar' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    const list = screen.getByRole('list', { name: 'Tareas pendientes' });
    expect(within(list).queryByRole('form')).not.toBeInTheDocument();
    for (const section of ['Detalle de la tarea']) {
      expect(within(dialog).getByRole('form', { name: section })).toBeInTheDocument();
    }
    expect(within(dialog).getByRole('region', { name: 'Etiquetas' })).toBeInTheDocument();
    expect(within(dialog).getByRole('region', { name: 'Subtareas' })).toBeInTheDocument();
  });

  it('closes with Escape, «Cancelar» and the backdrop, giving focus back to the row', async () => {
    installFakeApi({ tasks: [makeTask('t1', 'Llamar', 'a000')] });
    renderList();
    const opener = await screen.findByRole('button', { name: 'Editar «Llamar»' });

    await userEvent.click(opener);
    await userEvent.keyboard('{Escape}');
    await noDialog();
    expect(opener).toHaveFocus();

    await userEvent.click(opener);
    const names = within(screen.getByRole('form', { name: 'Detalle de la tarea' }))
      .getAllByRole('button')
      .map((b) => b.textContent);
    expect(names).toEqual(['Cancelar', 'Borrar tarea', 'Guardar']);
    expect(screen.queryByRole('button', { name: 'Cerrar' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await noDialog();

    await userEvent.click(opener);
    const backdrop = screen.getByRole('dialog').parentElement!;
    await userEvent.click(backdrop);
    await noDialog();
    expect(opener).toHaveFocus();
  });

  it('keeps Tab inside the modal', async () => {
    installFakeApi({ tasks: [makeTask('t1', 'Llamar', 'a000')] });
    renderList();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar «Llamar»' }));
    const dialog = screen.getByRole('dialog', { name: 'Llamar' });
    await within(dialog).findByRole('textbox', { name: 'Agregar una subtarea' });
    for (let i = 0; i < 60; i++) {
      await userEvent.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
    for (let i = 0; i < 5; i++) {
      await userEvent.tab({ shift: true });
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
  });

  it('saving from the modal updates the row and closes it', async () => {
    const { tasks } = installFakeApi({ tasks: [makeTask('t1', 'Llamar', 'a000')] });
    renderList();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar «Llamar»' }));
    const dialog = screen.getByRole('dialog', { name: 'Llamar' });
    const title = within(dialog).getByLabelText('Título');
    await userEvent.clear(title);
    await userEvent.type(title, 'Llamar a mamá');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await vi.waitFor(() => expect(tasks[0]!.title).toBe('Llamar a mamá'));
    await noDialog();
    expect(screen.getByRole('button', { name: 'Editar «Llamar a mamá»' })).toBeInTheDocument();
  });

  it('edits the title in the header only: one field, Enter saves, no line breaks', async () => {
    const { tasks } = installFakeApi({ tasks: [makeTask('t1', 'Llamar', 'a000')] });
    renderList();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar «Llamar»' }));
    const dialog = screen.getByRole('dialog', { name: 'Llamar' });
    const title = within(dialog).getByRole('textbox', { name: 'Título' });
    expect(within(dialog).getAllByDisplayValue('Llamar')).toEqual([title]);
    expect(within(dialog).queryByText('Título')).not.toBeInTheDocument();
    expect(title).toHaveFocus();

    await userEvent.clear(title);
    await userEvent.type(title, '{Enter}');
    expect(dialog).toBeInTheDocument();
    expect(tasks[0]!.title).toBe('Llamar');

    await userEvent.paste('Llamar\na mamá');
    expect(title).toHaveValue('Llamar a mamá');
    await userEvent.keyboard('{Enter}');
    await vi.waitFor(() => expect(tasks[0]!.title).toBe('Llamar a mamá'));
    await noDialog();
  });

  it('?task=<id> opens that task in the modal once', async () => {
    installFakeApi({ tasks: [makeTask('t1', 'Llamar', 'a000'), makeTask('t2', 'Pagar', 'a001')] });
    renderList('/lists/l1?task=t2');
    expect(await screen.findByRole('dialog', { name: 'Pagar' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await noDialog();
    // Closed by the user: the link does not reopen it.
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
