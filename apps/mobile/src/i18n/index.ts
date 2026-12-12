import { resolveLocale } from '@todo/shared';
import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';
import es from './es.json';

// Phone language decides (es by default, en for English), same rule as the web (ADR-007).
const languages = getLocales().map((l) => l.languageTag);

void i18n.use(initReactI18next).init({
  resources: { es: { translation: es }, en: { translation: en } },
  lng: resolveLocale(null, languages),
  fallbackLng: 'es',
  interpolation: { escapeValue: false },
});

export default i18n;
