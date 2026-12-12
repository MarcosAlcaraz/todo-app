import { describe, expect, it } from 'vitest';
import { ApiError } from '../lib/api';
import en from './en.json';
import es from './es.json';
import { authErrorKey } from './errors';

const keys = (value: unknown, prefix = ''): string[] =>
  value && typeof value === 'object'
    ? Object.entries(value).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k))
    : [prefix];

const lookup = (catalog: unknown, key: string) =>
  key
    .split('.')
    .reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], catalog);

describe('mobile i18n catalogs', () => {
  it('es and en have exactly the same keys, none empty', () => {
    expect(keys(en).sort()).toEqual(keys(es).sort());
    for (const key of keys(es)) {
      expect(lookup(es, key), key).not.toBe('');
      expect(lookup(en, key), key).not.toBe('');
    }
  });

  it('maps every auth error to a key present in both catalogs', () => {
    const cases: [unknown, 'login' | 'changePassword', string][] = [
      [new ApiError(401, 'invalid_credentials'), 'login', 'auth.errors.invalidCredentials'],
      [new ApiError(401, 'invalid_credentials'), 'changePassword', 'auth.errors.wrongCurrent'],
      [new ApiError(422, 'invalid_input'), 'changePassword', 'auth.errors.invalidNew'],
      [new ApiError(403, 'account_disabled'), 'login', 'auth.errors.disabled'],
      [new ApiError(429, 'too_many_attempts'), 'login', 'auth.errors.tooManyAttempts'],
      [new ApiError(500, 'internal'), 'login', 'auth.errors.generic'],
      [new TypeError('Network request failed'), 'login', 'auth.errors.network'],
    ];
    for (const [error, context, expected] of cases) {
      const key = authErrorKey(error, context);
      expect(key).toBe(expected);
      expect(typeof lookup(es, key)).toBe('string');
      expect(typeof lookup(en, key)).toBe('string');
    }
  });
});
