import { LOCALE_STORAGE_KEY } from '@todo/shared';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import i18n from './i18n';

function renderApp() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <App />
    </MemoryRouter>,
  );
}

describe('web App', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await i18n.changeLanguage('es');
    // Signed out: the session probe answers 200 with no user.
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('{"user":null}', { status: 200 }))),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders the initial screen in Spanish by default', () => {
    renderApp();
    expect(screen.getByRole('heading', { level: 1, name: "It's Done - ToDo" })).toBeInTheDocument();
    expect(screen.getByLabelText('Idioma')).toBeInTheDocument();
  });

  it('keeps theme, colour and language behind one menu; Escape and a click outside close it', async () => {
    renderApp();
    const button = screen.getByRole('button', { name: 'Tema, color e idioma' });
    expect(screen.getByLabelText('Tema')).not.toBeVisible();
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    for (const name of ['Tema', 'Elegir el color de la app', 'Idioma']) {
      expect(screen.getByLabelText(name)).toBeVisible();
    }
    await userEvent.keyboard('{Escape}');
    expect(screen.getByLabelText('Tema')).not.toBeVisible();
    expect(button).toHaveFocus();
    await userEvent.click(button);
    await userEvent.click(screen.getByRole('heading', { level: 1 }));
    expect(screen.getByLabelText('Tema')).not.toBeVisible();
  });

  it('applies and remembers the theme and accent chosen on this device', async () => {
    renderApp();
    await userEvent.click(screen.getByRole('button', { name: 'Tema, color e idioma' }));
    await userEvent.selectOptions(screen.getByLabelText('Tema'), 'dark');
    await userEvent.click(screen.getByLabelText('Elegir el color de la app'));
    await userEvent.click(screen.getByRole('button', { name: 'Verde azulado' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.dataset.accent).toBe('teal');
    expect(window.localStorage.getItem('todo.theme')).toBe('dark');
    expect(window.localStorage.getItem('todo.accent')).toBe('teal');
    await userEvent.selectOptions(screen.getByLabelText('Tema'), 'system');
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it('accepts any colour and derives readable tones from it', async () => {
    renderApp();
    await userEvent.click(screen.getByRole('button', { name: 'Tema, color e idioma' }));
    await userEvent.click(screen.getByLabelText('Elegir el color de la app'));
    await userEvent.type(screen.getByLabelText('Código de color (#rrggbb)'), 'E91E63');
    await userEvent.click(screen.getByRole('button', { name: 'Usar' }));
    const root = document.documentElement;
    expect(root.dataset.accent).toBe('custom');
    expect(root.style.getPropertyValue('--accent-light')).toMatch(/^#[0-9a-f]{6}$/);
    expect(window.localStorage.getItem('todo.accent')).toBe('#e91e63');
    // Back to a preset: the custom variables go away.
    await userEvent.click(screen.getByRole('button', { name: 'Azul' }));
    expect(root.dataset.accent).toBe('blue');
    expect(root.style.getPropertyValue('--accent-light')).toBe('');
  });

  it("uses the account's colour when signed in and saves changes to it", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        calls.push({ url, init });
        const body = url.endsWith('/auth/session')
          ? {
              user: {
                id: 'u1',
                username: 'ana',
                role: 'user',
                mustChangePassword: false,
                welcomeDismissed: true,
              },
            }
          : url.endsWith('/me/preferences')
            ? {
                preferences: {
                  defaultReminderMinutes: null,
                  timeZone: null,
                  email: null,
                  accent: init?.method === 'PATCH' ? 'green' : '#336699',
                },
              }
            : {};
        return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
      }),
    );
    renderApp();
    await vi.waitFor(() => expect(document.documentElement.dataset.accent).toBe('custom'));
    expect(window.localStorage.getItem('todo.accent')).toBe('#336699');
    await userEvent.click(screen.getByRole('button', { name: 'Tema, color e idioma' }));
    await userEvent.click(screen.getByLabelText('Elegir el color de la app'));
    await userEvent.click(screen.getByRole('button', { name: 'Verde' }));
    const patch = calls.find((c) => c.init?.method === 'PATCH');
    expect(patch?.url).toMatch(/\/me\/preferences$/);
    expect(JSON.parse(String(patch?.init?.body))).toEqual({ accent: 'green' });
  });

  it('switches to English without reload, persists the choice and updates <html lang>', async () => {
    renderApp();
    await userEvent.selectOptions(screen.getByLabelText('Idioma'), 'en');
    expect(screen.getByLabelText('Language')).toBeInTheDocument();
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });
});
