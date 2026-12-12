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

describe('admin App', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await i18n.changeLanguage('es');
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(JSON.stringify({ user: null }), { status: 200 }))),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders the login screen in Spanish by default', () => {
    renderApp();
    expect(
      screen.getByRole('heading', { level: 1, name: "Administración · It's Done" }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Iniciar sesión' })).toBeInTheDocument();
  });

  it('switches to English without reload and persists the choice', async () => {
    renderApp();
    await userEvent.selectOptions(screen.getByLabelText('Idioma'), 'en');
    expect(
      screen.getByRole('heading', { level: 1, name: "Admin · It's Done" }),
    ).toBeInTheDocument();
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });
});
