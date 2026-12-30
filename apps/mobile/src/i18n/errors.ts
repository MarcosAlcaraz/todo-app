import { ApiError } from '../lib/api';

/** i18n key for an auth failure; `context` tells a wrong login from a wrong current password. */
export function authErrorKey(
  error: unknown,
  context: 'login' | 'changePassword' | 'changeUsername',
): string {
  if (!(error instanceof ApiError)) return 'auth.errors.network';
  switch (error.code) {
    case 'invalid_credentials':
      return context === 'login' ? 'auth.errors.invalidCredentials' : 'auth.errors.wrongCurrent';
    case 'invalid_input':
      return context === 'login'
        ? 'auth.errors.invalidInput'
        : context === 'changeUsername'
          ? 'auth.errors.invalidUsername'
          : 'auth.errors.invalidNew';
    case 'username_taken':
      return 'auth.errors.usernameTaken';
    case 'account_disabled':
      return 'auth.errors.disabled';
    case 'too_many_attempts':
      return 'auth.errors.tooManyAttempts';
    default:
      return 'auth.errors.generic';
  }
}

/** i18n key for a failed list/task/subtask/tag call. */
export function dataErrorKey(error: unknown): string {
  if (!(error instanceof ApiError) || error.status === 0) return 'errors.network';
  switch (error.code) {
    case 'invalid_input':
      return 'errors.invalidInput';
    case 'quota_exceeded':
      return 'errors.quota';
    case 'not_found':
      return 'errors.notFound';
    case 'invalid_reminder':
      return 'errors.invalidReminder';
    case 'task_completed':
      return 'errors.taskCompleted';
    // shared-lists
    case 'user_not_found':
      return 'errors.sharing.userNotFound';
    case 'already_member':
      return 'errors.sharing.alreadyMember';
    case 'cannot_invite_self':
      return 'errors.sharing.self';
    case 'inbox_not_shareable':
      return 'errors.sharing.inbox';
    case 'members_limit':
      return 'errors.sharing.limit';
    case 'rate_limited':
      return 'errors.sharing.rateLimited';
    case 'assignee_not_member':
      return 'errors.sharing.notMember';
    case 'email_taken':
      return 'errors.sharing.emailTaken';
    case 'email_invalid':
      return 'errors.sharing.emailInvalid';
    default:
      return 'errors.generic';
  }
}
