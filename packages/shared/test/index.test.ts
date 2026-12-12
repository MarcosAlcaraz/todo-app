import { describe, expect, it } from 'vitest';
import { API_PREFIX, DEFAULT_LOCALE, SUPPORTED_LOCALES } from '../src/index.js';

describe('shared constants', () => {
  it('exposes the versioned API prefix and the supported locales', () => {
    expect(API_PREFIX).toBe('/api/v1');
    expect(SUPPORTED_LOCALES).toContain(DEFAULT_LOCALE);
  });
});
