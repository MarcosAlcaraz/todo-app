import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { api, ApiError } from '../../api/client';
import { useAuth } from './AuthContext';
import { TurnstileWidget } from './TurnstileWidget';

type Mode = 'register' | 'login';

/** Maps an API failure to an i18n key under `auth.errors`. */
function errorKey(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.status) {
      case 400:
        return 'turnstile';
      case 401:
        return 'invalidCredentials';
      case 403:
        return 'disabled';
      case 409:
        return 'usernameTaken';
      case 422:
        return 'invalidInput';
      case 429:
        return 'tooManyAttempts';
    }
  }
  return 'generic';
}

/** Shared register / login form. On success the user lands on the protected home (`/`). */
export function AuthForm({ mode }: { mode: Mode }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const usernameId = useId();
  const passwordId = useId();
  const errorId = useId();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isRegister = mode === 'register';

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const user = isRegister
        ? await api.register({ username, password, turnstileToken })
        : await api.login({ username, password });
      setUser(user);
      void navigate('/', { replace: true });
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby={`${usernameId}-title`} className="card">
      <h2 id={`${usernameId}-title`}>{t(`auth.${mode}.title`)}</h2>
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
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby={error ? errorId : undefined}
          />
          {isRegister && <small>{t('auth.passwordHint')}</small>}
        </div>
        {isRegister && <TurnstileWidget onToken={setTurnstileToken} />}
        {error && (
          <p id={errorId} role="alert">
            {t(`auth.errors.${error}`)}
          </p>
        )}
        <button type="submit" disabled={busy}>
          {t(`auth.${mode}.submit`)}
        </button>
      </form>
      <p>
        <Link to={isRegister ? '/login' : '/register'}>{t(`auth.${mode}.switch`)}</Link>
      </p>
    </section>
  );
}
