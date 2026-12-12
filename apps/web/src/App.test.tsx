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

  it('applies and remembers the theme and accent chosen on this device', async () => {
    renderApp();
    await userEvent.selectOptions(screen.getByLabelText('Tema'), 'dark');
    await userEvent.selectOptions(screen.getByLabelText('Color'), 'teal');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.dataset.accent).toBe('teal');
    expect(window.localStorage.getItem('todo.theme')).toBe('dark');
    expect(window.localStorage.getItem('todo.accent')).toBe('teal');
    await userEvent.selectOptions(screen.getByLabelText('Tema'), 'system');
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it('switches to English without reload, persists the choice and updates <html lang>', async () => {
    renderApp();
    await userEvent.selectOptions(screen.getByLabelText('Idioma'), 'en');
    expect(screen.getByLabelText('Language')).toBeInTheDocument();
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });
});
