import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../../api/client';
import { useAuth } from '../auth/AuthContext';

/** Changes the own username; the server asks for the password. */
export function UsernameForm() {
  const { t } = useTranslation();
  const { user, setUser } = useAuth();
  const id = useId();
  const [username, setUsername] = useState(user?.username ?? '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ kind: 'status' | 'alert'; text: string } | null>(null);
  const changed = username.trim().toLowerCase() !== user?.username && username.trim() !== '';

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!changed || !password) return;
    setBusy(true);
    setNote(null);
    try {
      const saved = await api.changeUsername({ username, currentPassword: password });
      setUser(saved);
      setUsername(saved.username);
      setPassword('');
      setNote({ kind: 'status', text: t('settings.usernameSaved') });
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 0;
      const key =
        status === 401
          ? 'auth.changePassword.errors.wrongCurrent'
          : status === 409
            ? 'auth.errors.usernameTaken'
            : status === 422
              ? 'settings.usernameInvalid'
              : 'settings.saveError';
      setNote({ kind: 'alert', text: t(key) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="settings-email">
      <label htmlFor={`${id}-name`}>{t('auth.username')}</label>
      <input
        id={`${id}-name`}
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={32}
        value={username}
        onChange={(e) => setUsername(e.target.value)}
      />
      {changed && (
        <>
          <label htmlFor={`${id}-password`}>{t('auth.changePassword.current')}</label>
          <input
            id={`${id}-password`}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </>
      )}
      <button type="submit" disabled={busy || !changed || !password}>
        {t('settings.usernameSave')}
      </button>
      <p className="hint">{t('settings.usernameHint')}</p>
      {note && <p role={note.kind}>{note.text}</p>}
    </form>
  );
}
