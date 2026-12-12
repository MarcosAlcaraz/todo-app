import {
  ACCENT_IDS,
  applyAppearance,
  readAppearance,
  saveAppearance,
  THEME_PREFERENCES,
  type AccentId,
  type Appearance,
  type ThemePreference,
} from '@todo/shared';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

const storage = () => (typeof localStorage === 'undefined' ? null : localStorage);

/** Applies this device's stored theme and accent before the first render. */
export function initAppearance() {
  applyAppearance(document.documentElement, readAppearance(storage()));
}

/** Theme (system, light, dark) and accent colour, remembered on this device. */
export function AppearanceSelector() {
  const { t } = useTranslation();
  const themeId = useId();
  const accentId = useId();
  const [appearance, setAppearance] = useState<Appearance>(() => readAppearance(storage()));

  function change(next: Appearance) {
    setAppearance(next);
    applyAppearance(document.documentElement, next);
    const store = storage();
    if (store) saveAppearance(store, next);
  }

  return (
    <div className="appearance">
      <label htmlFor={themeId}>{t('appearance.theme')}</label>{' '}
      <select
        id={themeId}
        value={appearance.theme}
        onChange={(e) => change({ ...appearance, theme: e.target.value as ThemePreference })}
      >
        {THEME_PREFERENCES.map((theme) => (
          <option key={theme} value={theme}>
            {t(`appearance.themes.${theme}`)}
          </option>
        ))}
      </select>{' '}
      <label htmlFor={accentId}>{t('appearance.accent')}</label>{' '}
      <select
        id={accentId}
        value={appearance.accent}
        onChange={(e) => change({ ...appearance, accent: e.target.value as AccentId })}
      >
        {ACCENT_IDS.map((accent) => (
          <option key={accent} value={accent}>
            {t(`appearance.accents.${accent}`)}
          </option>
        ))}
      </select>
    </div>
  );
}
