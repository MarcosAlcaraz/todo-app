import { useQueryClient } from '@tanstack/react-query';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { api, ApiError } from '../../api/client';
import { SESSION_KEY } from './session';

/** Maps an API failure to an i18n key under `auth.errors`. */
function errorKey(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'invalidCredentials';
    if (error.status === 403 && error.code === 'account_disabled') return 'disabled';
    if (error.status === 403 && error.code === 'password_change_required') return 'mustChange';
    if (error.status === 422) return 'invalidInput';
    if (error.status === 429) return 'tooManyAttempts';
  }
  return 'generic';
}

/** Admin sign-in. A valid non-admin account is sent to the access-denied screen (AC-50.1.3). */
export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const usernameId = useId();
  const passwordId = useId();
  const errorId = useId();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const user = await api.login({ username, password });
      queryClient.setQueryData(SESSION_KEY, user);
      void navigate('/', { replace: true });
    } catch (e) {
      if (e instanceof ApiError && e.status === 403 && e.code === 'forbidden') {
        void navigate('/denied', { replace: true });
      } else {
        setError(errorKey(e));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby={`${usernameId}-title`} className="card">
      <h2 id={`${usernameId}-title`}>{t('auth.login.title')}</h2>
      <form onSubmit={(e) => void onSubmit(e)} noValidate>
        <div>
          <label htmlFor={usernameId}>{t('auth.username')}</label>
          <input
            id={usernameId}
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            aria-describedby={error ? errorId : undefined}
          />
        </div>
        <div>
          <label htmlFor={passwordId}>{t('auth.password')}</label>
          <input
            id={passwordId}
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby={error ? errorId : undefined}
          />
        </div>
        {error && (
          <p id={errorId} role="alert">
            {t(`auth.errors.${error}`)}
          </p>
        )}
        <button type="submit" disabled={busy}>
          {t('auth.login.submit')}
        </button>
      </form>
    </section>
  );
}
