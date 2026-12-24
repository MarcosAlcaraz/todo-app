import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ACCENT_IDS,
  ACCENT_PALETTE,
  ACCENTS,
  accentShades,
  applyAppearance,
  contrast,
  hslToHex,
  isAccentChoice,
  isAccentId,
  normalizeHex,
  isThemePreference,
  readAppearance,
  saveAppearance,
  SURFACES,
} from '../src/brand.js';

describe('brand tokens', () => {
  it('computes WCAG contrast', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 0);
    expect(contrast('#777777', '#777777')).toBe(1);
  });

  it('keeps every accent readable (AA 4.5:1) in light and dark', () => {
    for (const id of ACCENT_IDS) {
      for (const mode of ['light', 'dark'] as const) {
        const { accent, onAccent } = ACCENTS[id][mode];
        const where = `${id}/${mode}`;
        expect(contrast(accent, onAccent), `${where} button label`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(accent, SURFACES[mode].bg), `${where} on page`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(accent, SURFACES[mode].surface), `${where} on card`).toBeGreaterThanOrEqual(
          4.5,
        );
      }
    }
  });

  it('keeps any custom colour readable by deriving a tone per mode', () => {
    const samples = [
      ...ACCENT_PALETTE,
      ...Array.from({ length: 36 }, (_, i) => hslToHex(i * 10, 1, 0.5)),
      '#ffffff',
      '#000000',
      '#ffff00',
      '#00ffff',
      '#0000ff',
      '#777777',
    ] as const;
    for (const hex of samples) {
      const shades = accentShades(hex);
      for (const mode of ['light', 'dark'] as const) {
        const { accent, onAccent } = shades[mode];
        const where = `${hex}/${mode}`;
        expect(contrast(accent, onAccent), `${where} label`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(accent, SURFACES[mode].bg), `${where} page`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(accent, SURFACES[mode].surface), `${where} card`).toBeGreaterThanOrEqual(
          4.5,
        );
      }
    }
    // A colour that already reads well is kept as chosen.
    expect(accentShades('#2557d6').light.accent).toBe('#2557d6');
    expect(accentShades('teal')).toBe(ACCENTS.teal);
  });

  it('accepts typed colours', () => {
    expect(normalizeHex(' #E91E63 ')).toBe('#e91e63');
    expect(normalizeHex('f0a')).toBe('#ff00aa');
    expect(normalizeHex('#12345')).toBeNull();
    expect(normalizeHex('pink')).toBeNull();
    expect(isAccentChoice('#e91e63')).toBe(true);
    expect(isAccentChoice('#E91E63')).toBe(false);
    expect(isAccentChoice('indigo')).toBe(true);
    expect(new Set(ACCENT_PALETTE).size).toBe(ACCENT_PALETTE.length);
  });

  it('validates stored preferences', () => {
    expect(isAccentId('teal')).toBe(true);
    expect(isAccentId('pink')).toBe(false);
    expect(isThemePreference('dark')).toBe(true);
    expect(isThemePreference(null)).toBe(false);
  });
});

describe('appearance on the web', () => {
  const memory = (initial: Record<string, string> = {}) => {
    const data = new Map(Object.entries(initial));
    return {
      data,
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
  };
  const root = () => {
    const attrs = new Map<string, string>();
    const props = new Map<string, string>();
    return {
      attrs,
      props,
      setAttribute: (n: string, v: string) => void attrs.set(n, v),
      removeAttribute: (n: string) => void attrs.delete(n),
      style: {
        setProperty: (n: string, v: string) => void props.set(n, v),
        removeProperty: (n: string) => void props.delete(n),
      },
    };
  };

  it('reads defaults when nothing valid is stored', () => {
    expect(readAppearance(memory({ 'todo.theme': 'neon', 'todo.accent': 'pink' }))).toEqual({
      theme: 'system',
      accent: 'blue',
    });
    expect(readAppearance(null)).toEqual({ theme: 'system', accent: 'blue' });
  });

  it('saves, reads back and applies the choice', () => {
    const store = memory();
    saveAppearance(store, { theme: 'dark', accent: 'teal' });
    const read = readAppearance(store);
    expect(read).toEqual({ theme: 'dark', accent: 'teal' });
    const el = root();
    applyAppearance(el, read);
    expect(Object.fromEntries(el.attrs)).toEqual({ 'data-theme': 'dark', 'data-accent': 'teal' });
    applyAppearance(el, { theme: 'system', accent: 'blue' });
    expect(Object.fromEntries(el.attrs)).toEqual({ 'data-accent': 'blue' });
  });

  it('applies a custom colour as CSS variables and clears them for a preset', () => {
    const store = memory();
    saveAppearance(store, { theme: 'light', accent: '#e91e63' });
    expect(readAppearance(store).accent).toBe('#e91e63');
    const el = root();
    applyAppearance(el, { theme: 'light', accent: '#e91e63' });
    const shades = accentShades('#e91e63');
    expect(el.attrs.get('data-accent')).toBe('custom');
    expect(Object.fromEntries(el.props)).toEqual({
      '--accent-light': shades.light.accent,
      '--on-accent-light': shades.light.onAccent,
      '--accent-dark': shades.dark.accent,
      '--on-accent-dark': shades.dark.onAccent,
    });
    applyAppearance(el, { theme: 'light', accent: 'green' });
    expect(el.props.size).toBe(0);
  });

  it('keeps the CSS accents in sync with the tokens', () => {
    const css = readFileSync(new URL('../styles/base.css', import.meta.url), 'utf8');
    for (const id of ACCENT_IDS) {
      const block = new RegExp(`\\[data-accent='${id}'\\] \\{([^}]*)\\}`).exec(css)?.[1] ?? '';
      expect(block, id).toContain(`--accent-light: ${ACCENTS[id].light.accent};`);
      expect(block, id).toContain(`--on-accent-light: ${ACCENTS[id].light.onAccent};`);
      expect(block, id).toContain(`--accent-dark: ${ACCENTS[id].dark.accent};`);
      expect(block, id).toContain(`--on-accent-dark: ${ACCENTS[id].dark.onAccent};`);
    }
  });
});
