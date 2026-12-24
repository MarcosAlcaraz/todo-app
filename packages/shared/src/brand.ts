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

/**
 * custom-accent: the accent is one of the presets or any `#rrggbb` the person picks. From a custom
 * colour each mode gets the nearest tone with AA contrast (`accentShades`), so it stays readable.
 */
export type CustomAccent = `#${string}`;
export type AccentChoice = AccentId | CustomAccent;

export const isCustomAccent = (value: unknown): value is CustomAccent =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/.test(value);
export const isAccentChoice = (value: unknown): value is AccentChoice =>
  isAccentId(value) || isCustomAccent(value);

/** `#RGB`, `rgb`, `#RRGGBB`… as typed → `#rrggbb`, or null when it is not a colour. */
export function normalizeHex(input: string): CustomAccent | null {
  const raw = input.trim().replace(/^#/, '').toLowerCase();
  const full = /^[0-9a-f]{3}$/.test(raw) ? [...raw].map((c) => c + c).join('') : raw;
  return /^[0-9a-f]{6}$/.test(full) ? `#${full}` : null;
}

type Hsl = [h: number, s: number, l: number];

function toHsl(hex: string): Hsl {
  const [r, g, b] = [0, 1, 2].map((i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255) as [
    number,
    number,
    number,
  ];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === r
      ? ((g - b) / d + (g < b ? 6 : 0)) / 6
      : max === g
        ? ((b - r) / d + 2) / 6
        : ((r - g) / d + 4) / 6;
  return [h * 360, s, l];
}

/** HSL (h 0–360, s and l 0–1) → `#rrggbb`. */
export function hslToHex(h: number, s: number, l: number): CustomAccent {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  const hex = (x: number) =>
    Math.round(Math.min(1, Math.max(0, x)) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${hex(f(0))}${hex(f(8))}${hex(f(4))}`;
}

const AA = 4.5;

/** Darkens (light mode) or lightens (dark mode) `hex` just enough to read on that mode's surfaces. */
function readableOn(hex: CustomAccent, mode: 'light' | 'dark'): CustomAccent {
  const { bg, surface } = SURFACES[mode];
  const ok = (c: string) => contrast(c, bg) >= AA && contrast(c, surface) >= AA;
  if (ok(hex)) return hex;
  const [h, s, l] = toHsl(hex);
  for (let step = 1; step <= 100; step++) {
    const next = hslToHex(h, s, mode === 'light' ? l - step / 100 : l + step / 100);
    if (ok(next)) return next;
  }
  return mode === 'light' ? '#000000' : '#ffffff';
}

/** Button label on `accent`: white, or a very dark tone of the same hue. */
function labelOn(accent: CustomAccent): string {
  if (contrast(accent, '#ffffff') >= AA) return '#ffffff';
  const [h, s] = toHsl(accent);
  const dark = hslToHex(h, Math.min(s, 0.6), 0.08);
  return contrast(accent, dark) >= AA ? dark : '#000000';
}

/** Accent and label colours of a choice in light and dark (presets as tuned; custom derived). */
export function accentShades(choice: AccentChoice): { light: AccentShades; dark: AccentShades } {
  if (isAccentId(choice)) return ACCENTS[choice];
  const light = readableOn(choice, 'light');
  const dark = readableOn(choice, 'dark');
  return {
    light: { accent: light, onAccent: labelOn(light) },
    dark: { accent: dark, onAccent: labelOn(dark) },
  };
}

/**
 * Colours offered by the pickers: 24 hues in three tones (vivid, deep, soft) plus greys. Any other
 * colour can still be typed as `#rrggbb`.
 */
export const ACCENT_PALETTE: readonly CustomAccent[] = [
  ...[
    [0.85, 0.5],
    [0.75, 0.36],
    [0.6, 0.68],
  ].flatMap(([s, l]) => Array.from({ length: 24 }, (_, i) => hslToHex(i * 15, s!, l!))),
  ...[0.15, 0.3, 0.45, 0.6, 0.75].map((l) => hslToHex(220, 0.08, l)),
];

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
  style: {
    setProperty(name: string, value: string): void;
    removeProperty(name: string): void;
  };
}

export interface Appearance {
  theme: ThemePreference;
  accent: AccentChoice;
}

const ACCENT_PROPERTIES = [
  '--accent-light',
  '--on-accent-light',
  '--accent-dark',
  '--on-accent-dark',
];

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
    accent: isAccentChoice(accent) ? accent : DEFAULT_ACCENT,
  };
}

/**
 * Sets `data-theme` (absent = follow the system) and the accent on the root element: presets as
 * `data-accent`, a custom colour as `data-accent="custom"` plus its derived CSS variables.
 */
export function applyAppearance(root: AttributeTarget, appearance: Appearance) {
  if (appearance.theme === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', appearance.theme);
  if (isAccentId(appearance.accent)) {
    root.setAttribute('data-accent', appearance.accent);
    for (const name of ACCENT_PROPERTIES) root.style.removeProperty(name);
    return;
  }
  const { light, dark } = accentShades(appearance.accent);
  root.setAttribute('data-accent', 'custom');
  const values = [light.accent, light.onAccent, dark.accent, dark.onAccent];
  ACCENT_PROPERTIES.forEach((name, i) => root.style.setProperty(name, values[i]!));
}

export function saveAppearance(store: KeyValueStore, appearance: Appearance) {
  try {
    store.setItem(THEME_STORAGE_KEY, appearance.theme);
    store.setItem(ACCENT_STORAGE_KEY, appearance.accent);
  } catch {
    // Not persisted; still applied for this visit.
  }
}
