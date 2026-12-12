import { describe, expect, it } from 'vitest';
import { LOCALE_STORAGE_KEY, resolveLocale } from '../src/index.js';

describe('resolveLocale', () => {
  it('exposes the storage key', () => {
    expect(LOCALE_STORAGE_KEY).toBe('todo.locale');
  });

  it('a valid stored locale wins over the browser languages', () => {
    expect(resolveLocale('es', ['en-US'])).toBe('es');
    expect(resolveLocale('en', ['fr-FR'])).toBe('en');
  });

  it('an English browser language resolves to en', () => {
    expect(resolveLocale(null, ['en-US'])).toBe('en');
    expect(resolveLocale(null, ['fr-FR', 'en-GB'])).toBe('en');
  });

  it('any other language resolves to es', () => {
    expect(resolveLocale(null, ['fr-FR'])).toBe('es');
    expect(resolveLocale(null, [])).toBe('es');
  });

  it('an invalid stored value is ignored', () => {
    expect(resolveLocale('xx', ['en-US'])).toBe('en');
    expect(resolveLocale('xx', ['fr-FR'])).toBe('es');
  });
});
