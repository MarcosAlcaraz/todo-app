import {
  ACCENT_IDS,
  ACCENT_PALETTE,
  accentShades,
  applyAppearance,
  isAccentChoice,
  isCustomAccent,
  normalizeHex,
  readAppearance,
  saveAppearance,
  THEME_PREFERENCES,
  type AccentChoice,
  type Appearance,
  type ThemePreference,
} from '@todo/shared';
import { ChevronDown, Palette, SunMoon } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from './api/client';
import { useAuth } from './features/auth/AuthContext';

const storage = () => (typeof localStorage === 'undefined' ? null : localStorage);

/** Applies this device's stored theme and accent before the first render. */
export function initAppearance() {
  applyAppearance(document.documentElement, readAppearance(storage()));
}

const isDark = () =>
  document.documentElement.dataset.theme === 'dark' ||
  (document.documentElement.dataset.theme !== 'light' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches);

/**
 * Theme (system, light, dark), remembered on this device, and the app colour: a preset, one of the
 * palette or any colour. Signed in, the colour is saved in the account (custom-accent) so the web
 * and the Android app share it.
 */
export function AppearanceSelector() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const themeId = useId();
  const hexId = useId();
  const [appearance, setAppearance] = useState<Appearance>(() => readAppearance(storage()));
  const [hex, setHex] = useState('');

  function apply(next: Appearance) {
    setAppearance(next);
    applyAppearance(document.documentElement, next);
    const store = storage();
    if (store) saveAppearance(store, next);
  }

  function pickAccent(accent: AccentChoice) {
    apply({ ...appearance, accent });
    setHex('');
    if (user) void api.preferences.update({ accent }).catch(() => undefined);
  }

  // The account's colour wins over this device's: read it on sign-in and when the tab comes back.
  const signedInId = user?.id;
  useEffect(() => {
    if (!signedInId) return;
    let active = true;
    const pull = () =>
      void api.preferences
        .get()
        .then((prefs) => {
          if (!active || !isAccentChoice(prefs.accent)) return;
          const accent = prefs.accent;
          setAppearance((current) => {
            if (current.accent === accent) return current;
            const next = { ...current, accent };
            applyAppearance(document.documentElement, next);
            const store = storage();
            if (store) saveAppearance(store, next);
            return next;
          });
        })
        .catch(() => undefined);
    pull();
    const onVisible = () => {
      if (document.visibilityState === 'visible') pull();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [signedInId]);

  const shown = accentShades(appearance.accent)[isDark() ? 'dark' : 'light'].accent;
  const typed = normalizeHex(hex);
  const swatch = (accent: AccentChoice, label: string) => (
    <button
      key={accent}
      type="button"
      className="accent-swatch"
      aria-label={label}
      aria-pressed={appearance.accent === accent}
      title={label}
      style={{ background: accentShades(accent)[isDark() ? 'dark' : 'light'].accent }}
      onClick={() => pickAccent(accent)}
    />
  );

  return (
    <>
      <div className="header-menu-row">
        <SunMoon size={18} aria-hidden="true" />
        <label htmlFor={themeId}>{t('appearance.theme')}</label>
        <select
          id={themeId}
          value={appearance.theme}
          onChange={(e) => apply({ ...appearance, theme: e.target.value as ThemePreference })}
        >
          {THEME_PREFERENCES.map((theme) => (
            <option key={theme} value={theme}>
              {t(`appearance.themes.${theme}`)}
            </option>
          ))}
        </select>
      </div>
      <details className="accent-picker">
        <summary className="header-menu-row" aria-label={t('appearance.accentOpen')}>
          <Palette size={18} aria-hidden="true" />
          <span className="header-menu-name">{t('appearance.accent')}</span>
          <span className="accent-dot" style={{ background: shown }} aria-hidden="true" />
          <ChevronDown size={16} aria-hidden="true" className="accent-chevron" />
        </summary>
        <div className="accent-panel" role="group" aria-label={t('appearance.accent')}>
          <p className="accent-heading">{t('appearance.presets')}</p>
          <div className="accent-grid">
            {ACCENT_IDS.map((id) => swatch(id, t(`appearance.accents.${id}`)))}
          </div>
          <p className="accent-heading">{t('appearance.palette')}</p>
          <div className="accent-grid accent-grid-dense">
            {ACCENT_PALETTE.map((color) => swatch(color, color))}
          </div>
          <p className="accent-heading">{t('appearance.anyColor')}</p>
          <div className="accent-custom">
            <input
              type="color"
              aria-label={t('appearance.picker')}
              value={isCustomAccent(appearance.accent) ? appearance.accent : shown}
              onChange={(e) => {
                const color = normalizeHex(e.target.value);
                if (color) pickAccent(color);
              }}
            />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (typed) pickAccent(typed);
              }}
            >
              <label htmlFor={hexId} className="visually-hidden">
                {t('appearance.hex')}
              </label>
              <input
                id={hexId}
                value={hex}
                placeholder="#e91e63"
                maxLength={7}
                spellCheck={false}
                aria-invalid={hex !== '' && !typed}
                onChange={(e) => setHex(e.target.value)}
              />{' '}
              <button type="submit" disabled={!typed}>
                {t('appearance.apply')}
              </button>
            </form>
          </div>
          <p className="accent-hint">{t(user ? 'appearance.syncHint' : 'appearance.localHint')}</p>
        </div>
      </details>
    </>
  );
}
