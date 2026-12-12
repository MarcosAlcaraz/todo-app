import { SUPPORTED_LOCALES, type Locale } from '@todo/shared';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { setLocale } from './i18n';

export function LanguageSelector() {
  const { t, i18n } = useTranslation();
  const id = useId();
  return (
    <div className="language">
      <label htmlFor={id}>{t('language.label')}</label>{' '}
      <select
        id={id}
        value={i18n.resolvedLanguage}
        onChange={(e) => void setLocale(e.target.value as Locale)}
      >
        {SUPPORTED_LOCALES.map((l) => (
          <option key={l} value={l}>
            {t(`language.${l}`)}
          </option>
        ))}
      </select>
    </div>
  );
}
