import { ApiError } from '../lib/api';

/** i18n key for an auth failure; `context` tells a wrong login from a wrong current password. */
export function authErrorKey(error: unknown, context: 'login' | 'changePassword'): string {
  if (!(error instanceof ApiError)) return 'auth.errors.network';
  switch (error.code) {
    case 'invalid_credentials':
      return context === 'login' ? 'auth.errors.invalidCredentials' : 'auth.errors.wrongCurrent';
    case 'invalid_input':
      return context === 'login' ? 'auth.errors.invalidInput' : 'auth.errors.invalidNew';
    case 'account_disabled':
      return 'auth.errors.disabled';
    case 'too_many_attempts':
      return 'auth.errors.tooManyAttempts';
    default:
      return 'auth.errors.generic';
  }
}
