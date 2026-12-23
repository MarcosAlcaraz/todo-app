import type { AdminSharingImpact, AdminUser } from '@todo/shared';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../../api/client';
import { Dialog } from './Dialog';

/** Maps an API failure to an i18n key under `users.errors`. */
function errorKey(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'email_taken') return 'emailTaken';
    if (error.code === 'invalid_input') return 'emailInvalid';
    if (error.status === 409 && error.code === 'last_admin') return 'lastAdmin';
    if (error.status === 409) return 'self';
    if (error.status === 404) return 'notFound';
    if (error.status === 422) return 'confirmation';
  }
  return 'generic';
}

type Dialogs = { kind: 'reset'; password: string } | { kind: 'delete' } | { kind: 'email' } | null;

interface Props {
  user: AdminUser;
  isSelf: boolean;
  /** Called after any change so the list reloads. */
  onChanged: () => void;
}

/** Row actions: reset password, disable/enable, delete and grant/revoke admin. */
export function UserActions({ user, isSelf, onChanged }: Props) {
  const { t } = useTranslation();
  const confirmId = useId();
  const [dialog, setDialog] = useState<Dialogs>(null);
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState(user.email ?? '');
  const [impact, setImpact] = useState<AdminSharingImpact | null>(null);
  const emailId = useId();

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  }

  const close = () => {
    // The temporary password only lives in this state: closing drops it from the DOM and memory.
    setDialog(null);
    setConfirm('');
    setCopied(false);
  };

  const name = user.username;
  const nextRole = user.role === 'admin' ? 'user' : 'admin';

  return (
    <div className="user-actions">
      <button
        type="button"
        disabled={isSelf || busy}
        aria-label={t('users.actions.reset', { username: name })}
        onClick={() =>
          void run(async () => {
            const password = await api.resetPassword(user.id);
            setDialog({ kind: 'reset', password });
          })
        }
      >
        {t('users.actions.resetShort')}
      </button>{' '}
      <button
        type="button"
        disabled={isSelf || busy}
        aria-label={t(user.status === 'active' ? 'users.actions.disable' : 'users.actions.enable', {
          username: name,
        })}
        onClick={() =>
          void run(async () => {
            await (user.status === 'active' ? api.disable(user.id) : api.enable(user.id));
            onChanged();
          })
        }
      >
        {t(user.status === 'active' ? 'users.actions.disableShort' : 'users.actions.enableShort')}
      </button>{' '}
      <button
        type="button"
        disabled={isSelf || busy}
        aria-label={t(`users.actions.makeRole.${nextRole}`, { username: name })}
        onClick={() =>
          void run(async () => {
            await api.setRole(user.id, nextRole);
            onChanged();
          })
        }
      >
        {t(`users.actions.makeRoleShort.${nextRole}`)}
      </button>{' '}
      <button
        type="button"
        disabled={busy}
        aria-label={t('users.actions.email', { username: name })}
        onClick={() => {
          setError(null);
          setEmail(user.email ?? '');
          setDialog({ kind: 'email' });
        }}
      >
        {t('users.actions.emailShort')}
      </button>{' '}
      <button
        type="button"
        disabled={isSelf || busy}
        aria-label={t('users.actions.delete', { username: name })}
        onClick={() => {
          setError(null);
          setImpact(null);
          setDialog({ kind: 'delete' });
          // shared-lists: warn when other people lose lists with this account.
          api
            .sharingImpact(user.id)
            .then(setImpact)
            .catch(() => {});
        }}
        className="btn-danger"
      >
        {t('users.actions.deleteShort')}
      </button>
      {error && dialog?.kind !== 'email' && <p role="alert">{t(`users.errors.${error}`)}</p>}
      {dialog?.kind === 'reset' && (
        <Dialog
          title={t('users.reset.title', { username: name })}
          onClose={() => {
            close();
            onChanged();
          }}
        >
          <p>{t('users.reset.warning')}</p>
          <p>
            <code data-testid="temporary-password">{dialog.password}</code>
          </p>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard
                ?.writeText(dialog.password)
                .then(() => setCopied(true))
                .catch(() => setCopied(false));
            }}
          >
            {t('users.reset.copy')}
          </button>{' '}
          {copied && <span role="status">{t('users.reset.copied')}</span>}{' '}
          <button
            type="button"
            onClick={() => {
              close();
              onChanged();
            }}
          >
            {t('users.reset.close')}
          </button>
        </Dialog>
      )}
      {dialog?.kind === 'email' && (
        <Dialog title={t('users.email.title', { username: name })} onClose={close}>
          <label htmlFor={emailId}>{t('users.email.label')}</label>{' '}
          <input
            id={emailId}
            type="email"
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <p>{t('users.email.hint')}</p>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await api.setEmail(user.id, email.trim() || null);
                close();
                onChanged();
              })
            }
          >
            {t('users.email.save')}
          </button>{' '}
          <button type="button" onClick={close}>
            {t('users.delete.cancel')}
          </button>
          {error && <p role="alert">{t(`users.errors.${error}`)}</p>}
        </Dialog>
      )}
      {dialog?.kind === 'delete' && (
        <Dialog title={t('users.delete.title', { username: name })} onClose={close}>
          <p>{t('users.delete.warning')}</p>
          {impact && impact.sharedLists > 0 && (
            <p role="alert">
              {t('users.delete.sharing', {
                count: impact.sharedLists,
                members: impact.members,
              })}
            </p>
          )}
          <label htmlFor={confirmId}>{t('users.delete.label', { username: name })}</label>{' '}
          <input
            id={confirmId}
            autoComplete="off"
            autoCapitalize="none"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />{' '}
          <button
            type="button"
            className="btn-danger"
            disabled={busy || confirm.trim().toLowerCase() !== name}
            onClick={() =>
              void run(async () => {
                await api.deleteUser(user.id, confirm.trim().toLowerCase());
                close();
                onChanged();
              })
            }
          >
            {t('users.delete.confirm')}
          </button>{' '}
          <button type="button" onClick={close}>
            {t('users.delete.cancel')}
          </button>
        </Dialog>
      )}
    </div>
  );
}
