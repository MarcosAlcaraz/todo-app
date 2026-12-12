import type { AdminBackup } from '@todo/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { api, ApiError } from '../../api/client';
import { Dialog } from '../users/Dialog';

const BACKUPS_KEY = ['admin-backups'] as const;

/** Maps an API failure to an i18n key under `backups`. */
function errorKey(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 503) return 'disabled';
    if (error.status === 409) return 'busy';
  }
  return 'actionError';
}

function formatSize(bytes: number, locale: string | undefined): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  const digits = unit === 0 || value >= 10 ? 0 : 1;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value)} ${units[unit]}`;
}

/** Copies on the server: back up now, or restore one (typed confirmation, safety copy first). */
export function BackupsPage() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [restoring, setRestoring] = useState<AdminBackup | null>(null);

  const backups = useQuery({ queryKey: BACKUPS_KEY, queryFn: api.listBackups, retry: false });
  const formatter = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const formatDate = (iso: string) => formatter.format(new Date(iso));

  async function createNow() {
    setCreating(true);
    setMessage(null);
    try {
      await api.createBackup();
      setMessage({ kind: 'ok', text: t('backups.created') });
      await queryClient.invalidateQueries({ queryKey: BACKUPS_KEY });
    } catch (error) {
      setMessage({ kind: 'error', text: t(`backups.${errorKey(error)}`) });
    } finally {
      setCreating(false);
    }
  }

  const loadError = backups.isError ? errorKey(backups.error) : null;
  const items = backups.data ?? [];

  return (
    <section aria-labelledby="backups-title" className="users-page">
      <div className="users-header">
        <h2 id="backups-title">{t('backups.title')}</h2>
        <button
          type="button"
          className="btn-primary"
          disabled={creating || loadError === 'disabled'}
          onClick={() => void createNow()}
        >
          {creating ? t('backups.creating') : t('backups.createNow')}
        </button>
      </div>
      <p className="page-intro">{t('backups.intro')}</p>

      {message &&
        (message.kind === 'ok' ? (
          <p role="status">{message.text}</p>
        ) : (
          <p role="alert">{message.text}</p>
        ))}
      {backups.isPending && <p role="status">{t('backups.loading')}</p>}
      {loadError && (
        <p role="alert">{t(loadError === 'disabled' ? 'backups.disabled' : 'backups.error')}</p>
      )}
      {backups.isSuccess && items.length === 0 && <p role="status">{t('backups.empty')}</p>}
      {items.length > 0 && (
        <div className="table-wrap">
          <table className="users-table">
            <caption>{t('backups.caption')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('backups.columns.date')}</th>
                <th scope="col">{t('backups.columns.kind')}</th>
                <th scope="col">{t('backups.columns.size')}</th>
                <th scope="col">{t('backups.columns.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((b) => (
                <tr key={b.id}>
                  <th scope="row">{formatDate(b.createdAt)}</th>
                  <td>{t(`backups.kinds.${b.kind}`)}</td>
                  <td>{formatSize(b.sizeBytes, i18n.resolvedLanguage)}</td>
                  <td>
                    <div className="user-actions">
                      <button
                        type="button"
                        aria-label={t('backups.restoreLabel', { date: formatDate(b.createdAt) })}
                        onClick={() => setRestoring(b)}
                      >
                        {t('backups.restore')}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {restoring && (
        <RestoreDialog
          backup={restoring}
          date={formatDate(restoring.createdAt)}
          onClose={() => setRestoring(null)}
        />
      )}
    </section>
  );
}

function RestoreDialog({
  backup,
  date,
  onClose,
}: {
  backup: AdminBackup;
  date: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const inputId = useId();
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [safetyCopy, setSafetyCopy] = useState<string | null>(null);

  async function restore() {
    setBusy(true);
    setError(null);
    try {
      const result = await api.restoreBackup(backup.id, confirm.trim());
      setSafetyCopy(result.safetyCopy);
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  }

  function goToLogin() {
    // The restored database has its own sessions: this one no longer exists.
    queryClient.clear();
    void navigate('/login', { replace: true });
  }

  if (safetyCopy) {
    return (
      <Dialog title={t('backups.dialog.title', { date })} onClose={goToLogin}>
        <p role="status">{t('backups.dialog.done', { safetyCopy })}</p>
        <button type="button" className="btn-primary" onClick={goToLogin}>
          {t('backups.dialog.login')}
        </button>
      </Dialog>
    );
  }

  return (
    <Dialog title={t('backups.dialog.title', { date })} onClose={busy ? () => {} : onClose}>
      <p>{t('backups.dialog.warning')}</p>
      <label htmlFor={inputId}>{t('backups.dialog.label', { id: backup.id })}</label>
      <input
        id={inputId}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        value={confirm}
        disabled={busy}
        onChange={(e) => setConfirm(e.target.value)}
      />
      {error && <p role="alert">{t(`backups.${error}`)}</p>}
      <button
        type="button"
        className="btn-danger"
        disabled={busy || confirm.trim() !== backup.id}
        onClick={() => void restore()}
      >
        {busy ? t('backups.dialog.restoring') : t('backups.dialog.confirm')}
      </button>
      <button type="button" disabled={busy} onClick={onClose}>
        {t('backups.dialog.cancel')}
      </button>
    </Dialog>
  );
}
