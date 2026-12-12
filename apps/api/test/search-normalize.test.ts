import { describe, expect, it } from 'vitest';
import { normalizeForSearch } from '../src/lib/search.js';

describe('normalizeForSearch', () => {
  it('lowercases and strips accents', () => {
    expect(normalizeForSearch('Café CON Leche')).toBe('cafe con leche');
    expect(normalizeForSearch('ÁÉÍÓÚ ü')).toBe('aeiou u');
  });

  it('keeps the empty string empty', () => {
    expect(normalizeForSearch('')).toBe('');
  });
});
