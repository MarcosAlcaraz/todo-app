import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ACCENT_IDS,
  ACCENTS,
  applyAppearance,
  contrast,
  isAccentId,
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
    return {
      attrs,
      setAttribute: (n: string, v: string) => void attrs.set(n, v),
      removeAttribute: (n: string) => void attrs.delete(n),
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
