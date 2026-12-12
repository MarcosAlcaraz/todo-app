/**
 * Brand identity (change brand-identity): name, accent palette, radii and font, shared by the web,
 * the admin panel and the Android app. Accents are tuned so text and buttons keep WCAG AA contrast
 * in light and dark (checked by test/brand.test.ts).
 */
export const BRAND_NAME = "It's Done - ToDo";
/** Under the launcher icon and in the browser tab, where space is short. */
export const BRAND_SHORT_NAME = "It's Done";

export const BRAND_FONT = 'Inter';

/** Corner radii in px: "very rounded" (buttons are pills). */
export const RADIUS = { sm: 10, md: 16, lg: 24, pill: 999 } as const;

export interface AccentShades {
  /** Accent as text/border and button fill. */
  accent: string;
  /** Text drawn on top of the accent (button label). */
  onAccent: string;
}

export const ACCENT_IDS = ['blue', 'indigo', 'teal', 'green', 'amber', 'graphite'] as const;
export type AccentId = (typeof ACCENT_IDS)[number];
export const DEFAULT_ACCENT: AccentId = 'blue';

export const ACCENTS: Record<AccentId, { light: AccentShades; dark: AccentShades }> = {
  blue: {
    light: { accent: '#2557d6', onAccent: '#ffffff' },
    dark: { accent: '#7aa2ff', onAccent: '#0b1020' },
  },
  indigo: {
    light: { accent: '#4f46e5', onAccent: '#ffffff' },
    dark: { accent: '#a29bff', onAccent: '#0e0b24' },
  },
  teal: {
    light: { accent: '#0b746f', onAccent: '#ffffff' },
    dark: { accent: '#45c7be', onAccent: '#04201e' },
  },
  green: {
    light: { accent: '#2b7a30', onAccent: '#ffffff' },
    dark: { accent: '#6cc070', onAccent: '#071c08' },
  },
  amber: {
    light: { accent: '#9a5a00', onAccent: '#ffffff' },
    dark: { accent: '#f0b354', onAccent: '#241500' },
  },
  graphite: {
    light: { accent: '#4b5563', onAccent: '#ffffff' },
    dark: { accent: '#b8bec8', onAccent: '#111418' },
  },
};

/** Backgrounds the accent is drawn on (page and card), per mode. */
export const SURFACES = {
  light: { bg: '#f5f5f7', surface: '#ffffff' },
  dark: { bg: '#000000', surface: '#1c1c1e' },
} as const;

export type ThemePreference = 'system' | 'light' | 'dark';
export const THEME_PREFERENCES: readonly ThemePreference[] = ['system', 'light', 'dark'];

export const isAccentId = (value: unknown): value is AccentId =>
  (ACCENT_IDS as readonly unknown[]).includes(value);
export const isThemePreference = (value: unknown): value is ThemePreference =>
  (THEME_PREFERENCES as readonly unknown[]).includes(value);

/** localStorage keys (web/admin) for the appearance chosen on this device. */
export const THEME_STORAGE_KEY = 'todo.theme';
export const ACCENT_STORAGE_KEY = 'todo.accent';

function channel(hex: string, index: number) {
  const value = parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance of `#rrggbb`. */
export function luminance(hex: string) {
  return 0.2126 * channel(hex, 0) + 0.7152 * channel(hex, 1) + 0.0722 * channel(hex, 2);
}

/** WCAG contrast ratio between two `#rrggbb` colours (1–21). */
export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** What the web and admin need from `localStorage` and `<html>`, without DOM types. */
interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
interface AttributeTarget {
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
}

export interface Appearance {
  theme: ThemePreference;
  accent: AccentId;
}

/** Stored choice of this device, with safe defaults for anything missing or unknown. */
export function readAppearance(store: KeyValueStore | null | undefined): Appearance {
  let theme: unknown = null;
  let accent: unknown = null;
  try {
    theme = store?.getItem(THEME_STORAGE_KEY);
    accent = store?.getItem(ACCENT_STORAGE_KEY);
  } catch {
    // Storage blocked (private mode): defaults.
  }
  return {
    theme: isThemePreference(theme) ? theme : 'system',
    accent: isAccentId(accent) ? accent : DEFAULT_ACCENT,
  };
}

/** Sets `data-theme` (absent = follow the system) and `data-accent` on the root element. */
export function applyAppearance(root: AttributeTarget, appearance: Appearance) {
  if (appearance.theme === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', appearance.theme);
  root.setAttribute('data-accent', appearance.accent);
}

export function saveAppearance(store: KeyValueStore, appearance: Appearance) {
  try {
    store.setItem(THEME_STORAGE_KEY, appearance.theme);
    store.setItem(ACCENT_STORAGE_KEY, appearance.accent);
  } catch {
    // Not persisted; still applied for this visit.
  }
}
