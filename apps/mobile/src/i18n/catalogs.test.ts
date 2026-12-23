import { describe, expect, it } from 'vitest';
import { ApiError } from '../lib/api';
import en from './en.json';
import es from './es.json';
import { TAG_COLORS } from '@todo/shared';
import { authErrorKey, dataErrorKey } from './errors';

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

  it('maps data errors to keys present in both catalogs', () => {
    const cases: [unknown, string][] = [
      [new ApiError(422, 'invalid_input'), 'errors.invalidInput'],
      [new ApiError(422, 'quota_exceeded'), 'errors.quota'],
      [new ApiError(404, 'not_found'), 'errors.notFound'],
      [new ApiError(422, 'invalid_reminder'), 'errors.invalidReminder'],
      [new ApiError(422, 'task_completed'), 'errors.taskCompleted'],
      [new ApiError(404, 'user_not_found'), 'errors.sharing.userNotFound'],
      [new ApiError(409, 'already_member'), 'errors.sharing.alreadyMember'],
      [new ApiError(422, 'cannot_invite_self'), 'errors.sharing.self'],
      [new ApiError(422, 'inbox_not_shareable'), 'errors.sharing.inbox'],
      [new ApiError(422, 'members_limit'), 'errors.sharing.limit'],
      [new ApiError(429, 'rate_limited'), 'errors.sharing.rateLimited'],
      [new ApiError(422, 'assignee_not_member'), 'errors.sharing.notMember'],
      [new ApiError(409, 'email_taken'), 'errors.sharing.emailTaken'],
      [new ApiError(422, 'email_invalid'), 'errors.sharing.emailInvalid'],
      [new ApiError(500, 'internal'), 'errors.generic'],
      [new ApiError(0, 'no_server'), 'errors.network'],
      [new TypeError('Network request failed'), 'errors.network'],
    ];
    for (const [error, expected] of cases) {
      expect(dataErrorKey(error)).toBe(expected);
      expect(typeof lookup(es, expected)).toBe('string');
      expect(typeof lookup(en, expected)).toBe('string');
    }
  });

  it('names every tag color of the palette', () => {
    expect(es.colors).toHaveLength(TAG_COLORS.length);
    expect(en.colors).toHaveLength(TAG_COLORS.length);
  });
});
