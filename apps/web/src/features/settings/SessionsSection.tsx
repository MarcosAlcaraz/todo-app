import type { SessionDto } from '@todo/shared';
import { useCallback, useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { api } from '../../api/client';
import { useAuth } from '../auth/AuthContext';

/** Signed-in devices: end one, end all the others, or sign out here. */
export function SessionsSection() {
  const { t, i18n } = useTranslation();
  const id = useId();
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [sessions, setSessions] = useState<SessionDto[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api.sessions.list().then(setSessions, () => setError(t('sessions.loadError')));
  }, [t]);
  useEffect(load, [load]);

  const when = (iso: string) =>
    new Date(iso).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' });

  async function end(session: SessionDto) {
    setError(null);
    try {
      await api.sessions.end(session.id);
      setSessions((prev) => prev?.filter((s) => s.id !== session.id) ?? null);
    } catch {
      setError(t('sessions.endError'));
    }
  }

  async function endOthers() {
    setError(null);
    try {
      const count = await api.sessions.endOthers();
      setMessage(t('sessions.endedOthers', { count }));
      load();
    } catch {
      setError(t('sessions.endError'));
    }
  }

  async function logout() {
    try {
      await api.logout();
    } finally {
      setUser(null);
      void navigate('/login');
    }
  }

  const others = sessions?.filter((s) => !s.current) ?? [];
  return (
    <section aria-labelledby={`${id}-title`} className="settings-page">
      <h3 id={`${id}-title`}>{t('sessions.title')}</h3>
      {sessions && (
        <ul className="session-list">
          {sessions.map((s) => (
            <li key={s.id}>
              <span>
                <strong>
                  {s.kind === 'mobile' ? '📱 ' : '💻 '}
                  {s.device ?? t(`sessions.kind.${s.kind}`)}
                </strong>
                {s.current && <span className="hint"> · {t('sessions.current')}</span>}
                <br />
                <span className="hint">
                  {t('sessions.lastUsed', { when: when(s.lastUsedAt) })} ·{' '}
                  {t('sessions.since', { when: when(s.createdAt) })}
                </span>
              </span>
              {!s.current && (
                <button
                  type="button"
                  aria-label={t('sessions.endLabel', {
                    device: s.device ?? t(`sessions.kind.${s.kind}`),
                  })}
                  onClick={() => void end(s)}
                >
                  {t('sessions.end')}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="focus-actions">
        {others.length > 0 && (
          <button type="button" onClick={() => void endOthers()}>
            {t('sessions.endOthers')}
          </button>
        )}
        <button type="button" onClick={() => void logout()}>
          {t('sessions.logout')}
        </button>
      </div>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
