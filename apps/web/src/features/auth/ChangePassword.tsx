import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { api, ApiError } from '../../api/client';
import { useAuth } from './AuthContext';

/** Maps an API failure to an i18n key under `auth.changePassword.errors`. */
function errorKey(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'wrongCurrent';
    if (error.status === 422) return 'invalidNew';
  }
  return 'generic';
}

/** Protected screen to change the own password; mandatory after an admin reset (A-017). */
export function ChangePassword() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, setUser } = useAuth();
  const titleId = useId();
  const currentId = useId();
  const newId = useId();
  const errorId = useId();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.changePassword({ currentPassword, newPassword });
      if (user) setUser({ ...user, mustChangePassword: false });
      void navigate('/', { replace: true });
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby={titleId} className="card">
      <h2 id={titleId}>{t('auth.changePassword.title')}</h2>
      {user?.mustChangePassword && <p role="status">{t('auth.changePassword.required')}</p>}
      <form onSubmit={(e) => void onSubmit(e)} noValidate>
        <div>
          <label htmlFor={currentId}>{t('auth.changePassword.current')}</label>
          <input
            id={currentId}
            type="password"
            autoComplete="current-password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            aria-describedby={error ? errorId : undefined}
          />
        </div>
        <div>
          <label htmlFor={newId}>{t('auth.changePassword.new')}</label>
          <input
            id={newId}
            type="password"
            autoComplete="new-password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            aria-describedby={error ? errorId : undefined}
          />
          <small>{t('auth.passwordHint')}</small>
        </div>
        {error && (
          <p id={errorId} role="alert">
            {t(`auth.changePassword.errors.${error}`)}
          </p>
        )}
        <button type="submit" disabled={busy}>
          {t('auth.changePassword.submit')}
        </button>
      </form>
    </section>
  );
}
