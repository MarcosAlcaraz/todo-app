import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OfflineBanner } from './OfflineBanner';
import i18n from './i18n';

const setOnLine = (value: boolean) =>
  Object.defineProperty(window.navigator, 'onLine', { value, configurable: true });

describe('OfflineBanner', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
    setOnLine(true);
  });
  afterEach(() => setOnLine(true));

  it('shows the notice on the offline event and hides it on online', () => {
    render(<OfflineBanner />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    act(() => {
      setOnLine(false);
      window.dispatchEvent(new Event('offline'));
    });
    expect(screen.getByRole('status')).toHaveTextContent('Sin conexión');

    act(() => {
      setOnLine(true);
      window.dispatchEvent(new Event('online'));
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('is visible from the start when the browser is already offline', () => {
    setOnLine(false);
    render(<OfflineBanner />);
    expect(screen.getByRole('status')).toBeInTheDocument();
  });
});
